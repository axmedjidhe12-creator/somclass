const User = require("../models/User");
const Permission = require("../models/Permission");
const UserPermission = require("../models/UserPermission");
const Role = require("../models/Role");
const UserUpload = require("../models/UserUpload");
const Activity = require("../models/Activity");
const express = require("express");
const route = express.Router();
const bcrypt = require("bcrypt");
const verifyRoles = require("../middlewares/verifyRoles");
let Roles = require("../roles");
const fs = require('fs');
const Device = require("../models/Device");
const { FOLDERS, uploadFile, deleteObject, resolveMediaUrl } = require("../utils/r2Storage");
const { parsePermissionIds, replaceUserExtraPermissions } = require("../utils/permissionHelpers");
const { assertStrongPassword, hashPassword } = require("../utils/passwordPolicy");
const { notFound } = require("../utils/errors");
const {
  tenantWhere,
  writableClientId,
  findAssignableRole,
  assertGrantablePermissions,
} = require("../utils/accessHelpers");

// Never sent to the browser.
const SECRET_FIELDS = [
  "password",
  "refresh_token",
  "reset_password_token",
  "registration_token",
  "confirmation_token",
  "device_otp",
];

const discardTempFile = (req) => {
  const file = req.files?.file;
  if (file?.tempFilePath) fs.unlink(file.tempFilePath, () => {});
};

// Runs before any upload: the upload step deletes the target's old photo, so
// the caller's right to edit that user has to be settled first.
const loadTargetUser = async (req, res, next) => {
  const id = req.body?.id;
  const user = id ? await User.findOne({ where: tenantWhere(req, { id }) }) : null;
  if (!user) {
    discardTempFile(req);
    return res.status(404).json({ error: true, message: "User Doesn't Exist" });
  }
  req.targetUser = user;
  next();
};

const requireSelf = (req, res, next) => {
  if (Number(req.body?.id) !== Number(req.user.id)) {
    discardTempFile(req);
    return res.status(403).json({ error: true, message: "You are not authorized!" });
  }
  next();
};

function normalizeDateOfBirth(value) {
  if (value == null || value === "") return undefined;
  const str = String(value).trim();
  if (!str || str.toLowerCase() === "invalid date") return undefined;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return str;
}

const validateNewUser = async (req, res, next) => {
  const { first_name, last_name, username } = req.body ?? {};
  const reject = (message) => {
    discardTempFile(req);
    return res.json({ error: true, message });
  };

  if (!username) return reject("Username is required!");
  if (await User.findOne({ where: { username } })) return reject("Username Already Exist!");
  if (!first_name) return reject("First name is required!");
  if (!last_name) return reject("Last name is required!");
  next();
};

const deleteFile = async (id) => {
    try {
      const oldFile = await UserUpload.findOne({ where: { id } })
      if(oldFile) {
        await deleteObject(oldFile.filepath)
        await UserUpload.destroy({where: {id: id}})
      }
      return
    } catch(e) {return}
}

const deleteProfilePhoto = async (id) => {
  try {
    const oldFile = await UserUpload.findOne({ where: { id } })
    if(oldFile) {
      await deleteObject(oldFile.filepath)
      await UserUpload.destroy({where: {id: id}})
    }
    return
  } catch(e) {return}
}

const uploadFilesProfile = (update = false) => {
  return async (req, res, next) => {
    try {
      if (!req.files || !req.files.file) {
        return next();
      }
      
      const file = req.files.file;

      if(update) {
        const id = req.body.id
        const user = await User.findOne({where: {id: id}})
        if(user?.upload_id) {
          await deleteProfilePhoto(user.upload_id)
        }
      }

      const uploaded = await uploadFile(file, FOLDERS.USER_PROFILE);
     
      const userUpload = await UserUpload.create({
        filename: uploaded.filename,
        mimetype: uploaded.mimetype,
        size: uploaded.size,
        filepath: uploaded.filepath,
        type: uploaded.type,
      });
      req.userUpload = userUpload.id;
      
      next();
    } catch (err) {
      return res.status(500).json({ error: true, message: err?.message || 'Upload failed' });
    }
  };
};

route.post(
  "/",
  verifyRoles(Roles.user_createRoles),
  validateNewUser,
  uploadFilesProfile(false),
  async (req, res) => {
    try {
      const {
        //basic
        first_name,
        last_name,
        username,
        email,
        phone,
        password,
        device,
        role,
        date_of_birth,
        gender,
        about_me,

        //other
        active,
        confirmed,
        permissions,

      } = req.body;

      const assignedRole = await findAssignableRole(req, role);
      await assertGrantablePermissions(req, parsePermissionIds(permissions));
      assertStrongPassword(password, assignedRole.key);

      const normalizedDateOfBirth = normalizeDateOfBirth(date_of_birth);
      const user = await User.create({
        //basic
        first_name: first_name ?? "",
        last_name: last_name ?? "",
        username: username ?? "",
        email: email ?? "",
        phone: phone ?? "",
        password: await hashPassword(password),
        // Chosen by an admin, so the owner must replace it at first login.
        must_change_password: true,
        upload_id: req.userUpload ?? null,
        role_id: role,
        ...(normalizedDateOfBirth !== undefined
          ? { date_of_birth: normalizedDateOfBirth }
          : {}),
        gender: gender,
        added_by: req.user.id,
        updated_by: req.user.id,
        about_me: about_me??"",

        //other
        active: active === true || active === "true",
        confirmed: confirmed === true || confirmed === "true",

        record_client_id: writableClientId(req, req.body.record_client_id),
        record_company_id: req.tenant.isSuperAdmin
          ? req.body.record_company_id || req.tenant.companyId
          : req.tenant.companyId,
        
      });

      await user.createDevice({
        device: device ?? "",
      });

      // Only store extras beyond the role — role permissions are inherited.
      if (permissions !== undefined && permissions !== null) {
        await replaceUserExtraPermissions({
          userId: user.id,
          roleId: role,
          permissionIds: permissions,
          addedBy: req.user.id,
        });
      }

      await Activity.create({
        activity: `new user "${user.first_name + " " + user.last_name}"`,
        type: "created",
        added_by: req.user.id,
      });
      return res.status(200).send({ message: "Successfully Registered" });
    } catch (err) {
      return res.status(err?.status || 500).json({
        error: true,
        message: err?.message || "Could not create user",
      });
    }
  }
);

route.delete("/", verifyRoles(Roles.user_destroyRoles), loadTargetUser, async (req,res)=>{
  try {
    const id = req.targetUser.id;
    const user = req.targetUser;
    if(user.active) {
      return res.json({error: true, message: "Deactivate User First!"})
    }

    if(user) {
      if(user.upload_id) {
        await deleteFile(user.upload_id)
      }
      await UserPermission.destroy({where: {user_id: id}})
      await Device.destroy({where: {user_id: id}})
      await Activity.create({
        activity: `user "${user.first_name + " " + user.last_name}"`,
        type: "deleted",
        added_by: req.user.id,
      });
      await User.destroy({where: {id: id}})
      return res.json({message: "Successfully Deleted"})
    } else {
      return res.json({message: "User Doesn't Exist"})
    }
  } catch (err) {
    return res.status(500).json({ error: true, message: err?.message || "Could not delete user" });
  }
})

route.put("/profile/update", requireSelf, uploadFilesProfile(true), async (req, res) => {
  try {
    const {
      id,
      first_name,
      last_name,
      username,
      email,
      phone,
      old_password,
      password,
      date_of_birth,
      gender,
      about_me,
    } = req.body;

    let passwordChanged = false;
    let incorrectOldPassword = false;

    if (!id) {
      return res.json({ error: true, message: "You have to pass id" });
    }

    // Users may only update their own profile via this endpoint
    if (Number(id) !== Number(req.user.id)) {
      return res.json({ error: true, message: "You are not authorized!" });
    }

    const user = await User.findOne({ where: { id } });
    if (!user) {
      return res.json({ error: true, message: "User Doesn't Exist" });
    }

    // Password-only change: require current password
    if (password || old_password) {
      if (!old_password || !password) {
        return res.json({
          error: true,
          message: "Current password and new password are required",
        });
      }
      assertStrongPassword(password, req.user.role_key);

      const isValidUser = await bcrypt.compare(old_password, user.password);
      if (!isValidUser) {
        return res.json({
          error: true,
          message: "Current password is incorrect",
          incorrectOldPassword: true,
          passwordChanged: false,
        });
      }

      if (password === old_password) {
        return res.json({
          error: true,
          message: "New password must be different from the current one",
        });
      }

      user.password = await hashPassword(password);
      user.must_change_password = false;
      passwordChanged = true;
      user.updated_by = req.user.id;
      await user.save();

      return res.json({
        message: "Password updated successfully",
        passwordChanged: true,
        incorrectOldPassword: false,
      });
    }

    if (username || email) {
      let emailUpdated = false;
      let usernameUpdated = false;
      let emailTaken = false;
      let usernameTaken = false;

      if (email) {
        const findUsersEmail = await User.findAll({ where: { email } });
        findUsersEmail?.forEach((us) => {
          if (email == us.email && user.id != us.id) emailTaken = true;
        });
        if (!emailTaken && email != user.email) {
          await User.update({ email }, { where: { id: user.id } });
          emailUpdated = true;
        }
      }
      if (username) {
        const findUsersUsername = await User.findAll({ where: { username } });
        findUsersUsername?.forEach((us) => {
          if (username == us.username && user.id != us.id) usernameTaken = true;
        });
        if (!usernameTaken && username != user.username) {
          await User.update({ username }, { where: { id: user.id } });
          usernameUpdated = true;
        }
      }
      return res.json({
        message: "Successfully Updated",
        emailTaken,
        emailUpdated,
        usernameTaken,
        usernameUpdated,
      });
    }

    if (first_name) user.first_name = first_name;
    if (last_name) user.last_name = last_name;
    if (gender) user.gender = gender;
    const normalizedDateOfBirth = normalizeDateOfBirth(date_of_birth);
    if (normalizedDateOfBirth !== undefined) {
      user.date_of_birth = normalizedDateOfBirth;
    }
    if (about_me != null) user.about_me = about_me;
    if (req.userUpload) user.upload_id = req.userUpload;
    if (phone) user.phone = phone;

    user.updated_by = req.user.id;
    await user.save();

    return res.json({
      message: "Successfully Updated",
      passwordChanged,
      incorrectOldPassword,
    });
  } catch (err) {
    return res.json({
      error: true,
      message: err?.message || "Something went wrong",
    });
  }
});

route.put("/", verifyRoles(Roles.user_saveRoles), loadTargetUser, uploadFilesProfile(true), async (req, res) => {
  try {
    const {
      //basic
      id,
      first_name,
      last_name,
      username,
      email,
      phone,
      password,
      role,
      date_of_birth,
      gender,
      about_me,
    
      //other
      active,
      confirmed,
      permissions,
    } = req.body;
    // return res.json({...req.body, problem: true})
    if(!id) {
      return res.json({error: true, message: "You have to pass id"})
    }
    const user = req.targetUser;
    const assignedRole = role
      ? await findAssignableRole(req, role)
      : await Role.findOne({ where: { id: user.role_id ?? null } });
    await assertGrantablePermissions(req, parsePermissionIds(permissions));
    let conflicts = { username: false, email: false };
    if (first_name) {
      user.first_name = first_name;
    }
    if (last_name) {
      user.last_name = last_name;
    }
    if (gender) {
      user.gender = gender;
    }
    const normalizedDateOfBirth = normalizeDateOfBirth(date_of_birth);
    if (normalizedDateOfBirth !== undefined) {
      user.date_of_birth = normalizedDateOfBirth;
    }
    if (about_me) {
      user.about_me = about_me;
    }
    
    if (username) {
      const findUsers = await User.findAll({
        where: { username: username },
      });
      if (findUsers.length <= 0) {
        user.username = username;
      } else {
        conflicts.username = true;
      }
    }
    if (email) {
      const findUsers = await User.findAll({
        where: { email: email },
      });
      if (findUsers.length <= 0) {
        user.email = email
      } else {
        conflicts.email = true
      }
    }
    if(req.userUpload) {
      user.upload_id = req.userUpload
    }
    
    if (phone) {
      user.phone = phone
    }
    if (password) {
      assertStrongPassword(password, assignedRole?.key);
      user.password = await hashPassword(password);
      user.must_change_password = Number(user.id) !== Number(req.user.id);
    }

    user.updated_by = req.user.id;

    //basic
    if(role) {
      user.role_id = role
    }
   
    //other
    if (active !== undefined) {
      user.active = active === true || active === "true";
    }
    if (confirmed !== undefined) {
      user.confirmed = confirmed === true || confirmed === "true";
    }
    
    await user.save();
    
 

    await Activity.create({
      activity: `user "${user.first_name + " " + user.last_name}"`,
      type: "updated",
      added_by: req.user.id,
    });
    // FormData always sends permissions as a string (possibly empty). Persist
    // only extras beyond the role — role permissions are inherited at auth time.
    if (permissions !== undefined && permissions !== null) {
      await replaceUserExtraPermissions({
        userId: id,
        roleId: user.role_id,
        permissionIds: permissions,
        addedBy: req.user.id,
      });
    }

    // Fetch the updated user with merged permissions to return to frontend
    const updatedUserRaw = await User.findOne({
      where: { id: id },
      attributes: { exclude: SECRET_FIELDS },
      include: [
        {
          model: Permission,
          attributes: ["permission"],
          through: { attributes: [] },
        },
        {
          model: Role,
          as: "roles",
          attributes: ["role"],
          include: [
            {
              model: Permission,
              attributes: ["permission"],
              through: { attributes: [] },
            }
          ]
        },
        {
          model: UserUpload,
          as: "url",
          attributes: ["filepath"],
        },
      ],
    });

    const directPermissions = updatedUserRaw.Permissions?.map(p => p.permission) || [];
    const rolePermissions = updatedUserRaw.roles?.Permissions?.map(p => p.permission) || [];
    const mergedPermissions = [...new Set([...directPermissions, ...rolePermissions])];

    const updatedUserResponse = {
      ...updatedUserRaw.toJSON(),
      permissions: mergedPermissions,
      direct_permissions: directPermissions,
    };

    return res.status(200).send({ 
      message: "Successfully Updated", 
      user: updatedUserResponse 
    });
  } catch (err) {
    return res.status(err?.status || 500).json({
      error: true,
      message: err?.message || "Could not update user",
    });
  }
});

route.get("/", verifyRoles(Roles.user_findAllRoles), async (req, res) => {
  try {

    await User.findAll({
      where: tenantWhere(req),
      attributes: [
        "id",
        "first_name",
        "last_name",
        "username",
        "email",
        "phone",
        "gender",
        "about_me",
        "date_of_birth",
        "active",
        "blocked",
        "confirmed",
        "role_id"
      ],
      include: [
        {
          model: Permission,
          attributes: ["permission"],
          through: { attributes: [] },
        },
        {
          model: Role,
          as: "roles",
          attributes: ["role"],
          include: [
            {
              model: Permission,
              attributes: ["permission"],
              through: { attributes: [] },
            }
          ]
        },
        {
          model: UserUpload,
          as: "url",
          attributes: ["filepath"],
        },
      ],
    }).then((users) => {
      let updatedUsers = [];
      users.map((user) => {
        {
          // Merge direct permissions and role permissions
          const directPermissions = user.Permissions?.map(p => p.permission) || [];
          const rolePermissions = user.roles?.Permissions?.map(p => p.permission) || [];
          const permissions = [...new Set([...directPermissions, ...rolePermissions])];

          var fullUrl = resolveMediaUrl(user?.url?.filepath, req);
            updatedUsers.push({
              id: user.id,
              first_name: user.first_name,
              last_name: user.last_name,
              full_name: user.first_name + " " + user.last_name,
              username: user.username,
              email: user.email,
              phone: user.phone,
              active: user.active,
              blocked: user.blocked,
              confirmed: user.confirmed,
              role: user.roles?.role,
              permissions: permissions,
              img_url: fullUrl,
              gender: user.gender,
              date_of_birth: user.date_of_birth,
              about_me: user.about_me,
              role_id: user.role_id,
              user: {
                name: user.first_name + " " + user.last_name,
                url: fullUrl,
              },

            });
          }
      });

      res.json(updatedUsers.sort((a, b) => b.id - a.id));
    });
  } catch (error) {
    res.status(error?.status || 500).json({ error: true, message: error.message });
  }
});

route.get("/:id", verifyRoles(Roles.user_findOneRoles), async (req, res) => {
  try {
    const id = req.params.id;
    await User.findOne({
      where: tenantWhere(req, { id }),
      attributes: { exclude: SECRET_FIELDS },
      include: [
        {
          model: Permission,
          attributes: ["permission"],
          through: { attributes: [] },
        },
        {
          model: Role,
          as: "roles",
          attributes: ["role"],
          include: [
            {
              model: Permission,
              attributes: ["permission"],
              through: { attributes: [] },
            }
          ]
        },
        {
          model: UserUpload,
          as: "url",
          attributes: ["filepath"],
        },
        
      ],
    }).then((user) => {
        if (!user) throw notFound("User Doesn't Exist");
        // Merge direct permissions and role permissions
        const directPermissions = user.Permissions?.map(p => p.permission) || [];
        const rolePermissions = user.roles?.Permissions?.map(p => p.permission) || [];
        const permissions = [...new Set([...directPermissions, ...rolePermissions])];

        var fullUrl = resolveMediaUrl(user?.url?.filepath, req);
          
          const updatedUser = {
            ...user.toJSON(),
            img_url: fullUrl,
            permissions: permissions,
            // Direct (user-assigned) permissions only, used to seed the edit form
            direct_permissions: directPermissions,
          }
      


      res.json(updatedUser);
    });
  } catch (error) {
    res.status(error?.status || 500).json({ error: true, message: error.message });
  }
});

module.exports = route;
