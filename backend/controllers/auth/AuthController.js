const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const CryptoJS = require("crypto-js");
const Sequelize = require("sequelize");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { env } = require("../../config/env");
const User = require("../../models/User");
const Device = require("../../models/Device");
const Role = require("../../models/Role");
const { sendEmailLink } = require("../../middlewares/emailController");
const { assertStrongPassword, hashPassword } = require("../../utils/passwordPolicy");
const { findSessionUser, buildSession, setRefreshCookie } = require("../../utils/sessionHelpers");

const route = express.Router();

const decrypt = (encryptedText, key) => {
  if (!encryptedText || !key) return null;
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedText, key);
    const originalText = bytes.toString(CryptoJS.enc.Utf8);
    return originalText || null;
  } catch {
    return null;
  }
};

const parseLoginPayload = (body = {}) => {
  if (body.data) {
    const decryptedData = decrypt(body.data, mlek);
    if (decryptedData) {
      try {
        return JSON.parse(decryptedData);
      } catch {
        return {};
      }
    }
  }

  if (body.userOrEmail && body.password) {
    return {
      userOrEmail: body.userOrEmail,
      password: body.password,
      device: body.device,
      otp: body.otp,
    };
  }

  return {};
};

const mlek = "1edwrdkjakjfdk";

const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 5, // limit each combination of username and device to 5 attempts per windowMs
  keyGenerator: (req) => {
    const { userOrEmail, device } = parseLoginPayload(req.body);
    return `${userOrEmail || "unknown"}-${device || "unknown"}`;
  },
  handler: (req, res) => {
    const retryAfter = Math.ceil((req.rateLimit.resetTime - Date.now()) / 60000);
    res.json({
      error: true,
      message: `Too many login attempts. Try again in ${retryAfter} minute${retryAfter > 1 ? "s" : ""}.`
    });
  }
});

route.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const extractedData = parseLoginPayload(req.body);
    const rateLimitRemaining = req.rateLimit ? req.rateLimit.remaining : "unknown"
    const { userOrEmail, password, device, otp="" } = extractedData;
    if (!userOrEmail || !password)
      return res
        .status(400)
        .json({ message: "Both username/email and password are required." });
    let where = {}
    if (env.EMAIL_AUTH) {
      where = Sequelize.or({ username: userOrEmail }, { email: userOrEmail })
    } else {
      where = { username: userOrEmail }
    }
    const user = await findSessionUser(where);

    if (!user)
      return res
        .status(401)
        .send({ message: "Incorrect Credentials."+(rateLimitRemaining != "unknown" ? " ( " + rateLimitRemaining + " attempts left )" : "") }); 
    const isValidUser = await bcrypt.compare(password, user.password);
    if (!isValidUser)
      return res
        .status(401)
        .send({ message: "Incorrect Credentials."+(rateLimitRemaining != "unknown" ? " ( " + rateLimitRemaining + " attempts left )" : "") });

    if(!user?.active) {
      return res.json({error: true, message: "You account has been disabled."})
    }
    const devices = await Device.findOne({
      where: { device: device ?? null, user_id: user.id },
    });

    let checkDevice = env.SMS_VERIFICATION;
    if(checkDevice && String(otp)?.length == 6 && user?.device_otp == otp && device) {
      await user.createDevice({
        device: device,
      });
      user.device_otp = null
      await user.save();
      checkDevice = false;
    } else if(String(otp) && device && user?.device_otp != otp && user?.device_otp) {
      return res.json({error: true, message: "Invalid OTP. Please try again."})
    }

    if(!devices && checkDevice) {
      const otp =  Math.floor(100000 + Math.random() * 900000);
      user.device_otp = String(otp);
      await user.save();
      return res.json({error: true, message: "Please verify your device"})
    }

    const session = await buildSession(req, user);
    const refreshToken = jwt.sign({ id: user.id }, env.REFRESH_TOKEN_SECRET, {
      expiresIn: env.REFRESH_TOKEN_EXPIRES_IN,
      algorithm: "HS256",
    });
    user.refresh_token = refreshToken;
    await user.save();
    setRefreshCookie(res, refreshToken);

    const key = `${userOrEmail}-${device}`;
    // Reset the rate limit for this key
    loginLimiter.resetKey(key);
    // Proceed with successful login response
    return res.json({ ...session, message: "Successfully Logged In!" });
  } catch (e) {
    next(e);
  }
});

route.post("/verify_email", async (req, res) => {
  const { token } = req.body;
  if (!token) return res.json({ error: true, message: "Email Not Verified!" });
  try {
    const decodedToken = jwt.verify(token, env.ACCESS_TOKEN_SECRET, {
      algorithms: ["HS256"],
    });
    const user = await User.findOne({ where: { id: decodedToken.id } });
    if (user) {
      user.confirmed = 1;
      await user.save();
      if (decodedToken?.device) {
        await user.createDevice({
          device: decodedToken.device,
        });
      }
      return res.json({ message: "Email Verified Successfully" });
    }
    res.json({ error: true, message: "Token Expired, Try Again Later!" });
  } catch (e) {
    res.sendStatus(401);
  }
});

route.post("/verify_new_device", async (req, res) => {
  const { token } = req.body;
  if (!token) return res.json({ error: true, message: "Device Not Verified!" });
  try {
    const decodedToken = jwt.verify(token, env.ACCESS_TOKEN_SECRET, {
      algorithms: ["HS256"],
    });
    const user = await User.findOne({ where: { id: decodedToken.id } });
    if (user) {
      user.confirmed = 1;
      await user.save();
      if (decodedToken?.device) {
        await user.createDevice({
          device: decodedToken.device,
        });
      }
      return res.json({ message: "Device Verified Successfully" });
    }
    res.json({ error: true, message: "Token Expired, Try Again Later!" });
  } catch (e) {
    res.sendStatus(401);
  }
});

route.post("/reset_password", async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ where: { email } });
    if (user) {
      const token = jwt.sign({ id: user.id }, env.ACCESS_TOKEN_SECRET, {
        expiresIn: env.EMAIL_TOKEN_EXPIRES_IN,
        algorithm: "HS256",
      });
      if (token) {
        user.reset_password_token = token;
        user.save();
        const result = await sendEmailLink({
          send_to: user?.email,
          token: token,
          type: "reset-password",
          username: user?.first_name + " " + user?.last_name,
        });
        if (result == true) {
          return res.json({
            message: "We have send you a reset link to your email address",
          });
        } else {
          return res.json({
            message: "Error in the email server, check back again soon",
          });
        }
      } else {
        res.json({ error: true, message: "Something went wrong" });
      }
    } else {
      res.json({ error: true, message: "Email doesn't exist" });
    }
  } catch (e) {
    return res.status(e?.status || 500).json({ error: true, message: e?.status ? e.message : "Something went wrong" });
  }
});

const verifyResetToken = (token) => {
  const jData = jwt.verify(
    token,
    env.ACCESS_TOKEN_SECRET,
    { algorithms: ["HS256"] },
    (err, decoded) => {
      if (err) return { status: false };
      return { status: true, decoded: decoded };
    }
  );
  return jData;
};

route.post("/set_new_password", async (req, res) => {
  try {
    const { newPassword, resetToken } = req.body;
    const user = await User.findOne({
      where: { reset_password_token: resetToken },
    });
    if (user) {
      const { status, decoded } = verifyResetToken(resetToken);
      if (!newPassword) {
        if (status == true) {
          return res.json({ error: false, message: "Valid Token" });
        } else {
          return res.json({ error: true, message: "Token Expired" });
        }
      } else {
        if (status == true && newPassword) {
          const role = await Role.findOne({ where: { id: user.role_id ?? null } });
          assertStrongPassword(newPassword, role?.key);
          user.password = await hashPassword(newPassword);
          user.reset_password_token = "";
          user.must_change_password = false;
          user.confirmed = 1;
          await user.save();
          if (decoded?.device) {
            await user.createDevice({
              device: decoded?.device,
            });
          }
          return res.json({ message: "Successfully Updated" });
        } else {
          return res.json({ error: true, message: "Token Expired" });
        }
      }
    } else {
      return res.json({ error: true, message: "Invalid Token" });
    }
  } catch (e) {
    return res.status(e?.status || 500).json({ error: true, message: e?.status ? e.message : "Something went wrong" });
  }
});

module.exports = route;
