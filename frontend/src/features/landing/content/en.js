// The privacy and terms pages, in English. {appName} becomes the name of the service.
// These are promises to schools: change them only when the system changes, keep
// so.js the same, and have someone who knows the law read them first.
const updated = "Last changed: 27/12/2026";

export default {
  privacy: {
    title: "Privacy Policy",
    subtitle: "What we keep, why, where it is and for how long.",
    updated,
    sections: [
      {
        heading: "Us and the school",
        paragraphs: [
          "{appName} is a system schools use to run their students, parents, staff, fees, attendance and grades.",
          "The school decides what is entered and who gets an account, and it is responsible for that information. {appName} keeps it and uses it for that school only.",
          "We follow Ethiopia's Personal Data Protection Proclamation (No. 1321/2024).",
        ],
      },
      {
        heading: "What we keep",
        items: [
          "Students: name, gender, date of birth, date of admission, class, a photo if the school adds one, attendance, grades, bills and payments.",
          "Parents: name, phone number and relationship to the student.",
          "Everyone with an account: name, username, phone, e-mail if given, role and photo. We never keep the password itself, only a form of it that cannot be turned back.",
          "Activity log: who changed what and when, with the IP address and browser it came from. Sign-ins likewise: when, the IP address and the browser.",
          "Messages: when a WhatsApp message is sent from {appName}, we record who it went to (name and phone), which kind of message and when. The message itself is sent by WhatsApp from the person's own phone.",
          "In your browser: small files (cookies). One keeps you signed in, for 7 days. Another recognises a browser you have used before, for 180 days, so that nobody else's wrong guesses can keep you out. The rest is your own choices, such as the language and the colours. Nothing there is used to follow you.",
          "The server's technical log: the page opened, the time, the result and the IP address. Passwords and what is typed into forms are not in it.",
        ],
      },
      {
        heading: "Why we use it",
        paragraphs: [
          "Only for the school's work: bills and receipts, attendance, grades and report cards, messages to parents, reports and keeping accounts safe.",
          "We do not sell the information, use it for advertising, or give it to anyone else, unless the law requires us to.",
        ],
      },
      {
        heading: "Who can see it",
        items: [
          "Each school sees only its own information. No other school can see it.",
          "Inside a school, each person sees only what their role allows.",
          "Parents and students with an account see only their own information and their children's.",
          "The {appName} team enters a school only to help or to fix a problem. Every entry is written in the school's activity log, which the school can see.",
        ],
      },
      {
        heading: "Where it is kept",
        items: [
          "The information and photos are on a server in Ethiopia.",
          "Every night a backup is made. It is encrypted (AES-256) before it leaves the server, and then kept in Cloudflare R2, which may be outside Ethiopia. Only we hold the key that opens it; Cloudflare cannot read it.",
          "Error alerts and the check that the site is up carry no personal information.",
        ],
      },
      {
        heading: "How long we keep it",
        items: [
          "A school's information is kept while the school uses {appName}. A student who leaves or graduates is marked as such, not deleted, so their receipts and results remain.",
          "Nightly backups: 30 days, then they are deleted automatically.",
          "The server's technical log: 30 days at most.",
          "When a school stops using {appName}, we give it all its information in Excel. Then, on its written request, we delete it from the server. Backups drop it within 30 days.",
        ],
      },
      {
        heading: "How we protect it",
        items: [
          "The connection between the browser and the server is encrypted (HTTPS).",
          "The {appName} team signs in with a password and a code from the phone.",
          "The link to a photo stops working within an hour.",
          "After 5 wrong passwords, signing in is stopped for 15 minutes. A password given by the school must be changed at the first sign-in.",
          "The role decides what each person can see and do. Important changes are recorded.",
          "Backups are encrypted, and every month one is restored to check that it works.",
        ],
      },
      {
        heading: "Children",
        paragraphs: [
          "Most students are children. The school enters their information, which it has from the parents at enrolment. The school should tell parents what is kept and why. Children's information is used only for the school's work.",
        ],
      },
      {
        heading: "Your rights",
        paragraphs: [
          "Any parent, student or staff member may ask to see their information, to have it corrected or to have it deleted. Send the request to the school, which decides about its records; we help the school with it.",
          "Some records, such as payment receipts, the school may need to keep even when asked to delete them.",
        ],
      },
      {
        heading: "If information is put at risk",
        paragraphs: [
          "If information reaches someone not allowed to see it, or is lost, we tell the school at once and do what the law requires, including informing the Ethiopian Communications Authority.",
        ],
      },
      {
        heading: "Changes to this page",
        paragraphs: [
          "If something important on this page changes, we tell schools before it takes effect. The date at the top says when it last changed.",
        ],
      },
      {
        heading: "Contact us",
        paragraphs: ["A question or a request about your information? Contact us:"],
        contact: true,
      },
    ],
  },

  terms: {
    title: "Terms of Service",
    subtitle: "The rules for using {appName}.",
    updated,
    sections: [
      {
        heading: "The agreement",
        paragraphs: [
          "These terms are the agreement between {appName} and the school that uses it. Everyone with an account at the school accepts them by using {appName}.",
          "If the school has a written agreement with us, that agreement wins where the two differ.",
        ],
      },
      {
        heading: "The service",
        paragraphs: [
          "{appName} keeps the school's records of students, parents and staff, bills and receipts, attendance, grades, report cards, messages and reports.",
          "We try to keep the service running day and night. Planned maintenance happens outside school hours and is announced. We cannot promise it never stops: the internet or the power can fail.",
        ],
      },
      {
        heading: "The school's duties",
        items: [
          "Enter correct information, and use {appName} only to run the school, lawfully.",
          "Tell parents what is kept about the students and why.",
          "Decide who gets an account and which role. Close the account of anyone who leaves the school at once.",
          "Check fees, grades and report cards before they are printed or given to parents.",
        ],
      },
      {
        heading: "Your account",
        items: [
          "Give your password to nobody, and let nobody else use your account.",
          "Change the password the school gave you at the first sign-in.",
          "If you think someone else has used your account, tell the school's administrator at once.",
          "You are responsible for what is done with your account, and it is recorded.",
        ],
      },
      {
        heading: "Not allowed",
        items: [
          "Trying to see another school's information, or what your role does not allow.",
          "Attacking, breaking or overloading {appName}, or collecting its information with a program.",
          "False, abusive or unlawful messages or announcements.",
        ],
      },
      {
        heading: "The school's information",
        paragraphs: [
          "The school's information belongs to the school. We use it only as the Privacy Policy says.",
          "The school's administrator can download it in Excel at any time: Settings → Export data.",
        ],
        link: { to: "/privacy", label: "Privacy Policy" },
      },
      {
        heading: "Payment",
        paragraphs: [
          "The price and how it is paid are agreed with the school. If payment is late, we may suspend the school's account after a notice. Suspension deletes nothing, and the account opens again once it is paid.",
        ],
      },
      {
        heading: "Ending",
        paragraphs: [
          "A school can stop using {appName} at any time. We give it its information and then delete it as the Privacy Policy says.",
          "We may suspend an account or a school that breaks these terms or puts other people's information at risk. Usually we warn first.",
        ],
      },
      {
        heading: "Limits of liability",
        paragraphs: [
          "We work to keep {appName} correct and safe. We are not liable for losses caused by wrong information entered, a password given to someone else, or internet and power cuts. As far as the law allows, our liability is limited to what the school paid us in the last 12 months.",
        ],
      },
      {
        heading: "Changes to these terms",
        paragraphs: [
          "If something important in these terms changes, we tell schools before it takes effect. Using {appName} after that counts as accepting it.",
        ],
      },
      {
        heading: "Law",
        paragraphs: ["These terms are governed by the laws of the Federal Democratic Republic of Ethiopia."],
      },
      {
        heading: "Contact us",
        paragraphs: ["A question about these terms? Contact us:"],
        contact: true,
      },
    ],
  },
};
