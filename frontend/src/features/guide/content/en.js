// **…** marks the words the user sees on the screen. Images: public/guide/en
export default [
  {
    id: "start",
    title: "Getting started: everyone",
    topics: [
      {
        title: "Sign in",
        image: { name: "login", phone: true },
        steps: [
          "Open SOMclass and tap **Sign in**.",
          "Enter the **School code**, your username or phone number, and the password your school gave you.",
          "The first time you are asked for a new password. Choose one you remember and give it to nobody.",
        ],
        note: "Forgot your password? The school administrator gives you a new one. After 5 wrong tries the account is locked for 15 minutes.",
      },
      {
        title: "Language and menu",
        steps: [
          "The button **Soomaali** or **English** at the top changes the language.",
          "On a phone, the button at the top left opens the menu.",
          "The menu shows only what your work needs.",
        ],
      },
      {
        title: "Put it on your phone like an app",
        steps: [
          "Open SOMclass in Chrome and tap the three dots at the top.",
          "Choose **Add to Home screen**. The SOMclass icon appears on your screen.",
        ],
      },
    ],
  },
  {
    id: "setup",
    title: "Administrator: preparing the school",
    intro: "Follow this order. You do it once; only the academic year and the classes come back every year.",
    topics: [
      {
        title: "1. School profile",
        image: { name: "school" },
        steps: [
          "Open **School profile**. Enter the name, phone and logo of the school.",
          "Choose the weekend days, the pass mark and the calendar (Gregorian or Ethiopian).",
          "Tap **Save**.",
        ],
        note: "Check the weekend days before anyone takes attendance.",
      },
      {
        title: "2. Year, subjects and classes",
        image: { name: "class" },
        steps: [
          "**Academic years** → **New year**: enter the start, the end and the number of terms.",
          "**Subjects** → **New subject**: add every subject once.",
          "**Classes** → **New class**: choose the grade, the section and the class teacher.",
          "Open the class, tap **Add subjects**, then choose a teacher for each subject.",
        ],
        note: "A teacher can enter grades only for the subjects given to them.",
      },
      {
        title: "3. Staff",
        steps: [
          "**Users** → **New user**: enter the name, username and role (Teacher, Accountant…).",
          "A temporary password is shown once. Send it to the person right away.",
        ],
      },
      {
        title: "4. Students: Excel or one by one",
        image: { name: "import" },
        steps: [
          "**Students** → **Import from Excel** → download the **Excel template**.",
          "Fill in the template, then choose the file. Every row is checked before anything is stored.",
          "Correct the errors, choose the file again and tap **Store**.",
          "For one student: **Students** → **New student**.",
        ],
        note: "Write the same parent phone for brothers and sisters. That links them to one parent.",
      },
      {
        title: "5. Accounts for parents and students",
        steps: [
          "Open the page of the student or parent and create the account.",
          "Send the temporary password by WhatsApp. Parents sign in with their phone number.",
        ],
      },
    ],
  },
  {
    id: "fees",
    title: "Accountant: fees",
    topics: [
      {
        title: "Fee setup (start of the year)",
        steps: [
          "**Fee setup** → **New fee item**: the name, the amount, how often and for which classes.",
          "**Billing periods** → **Create the year's periods**.",
          "**Discounts**: add students who pay less, before the invoices are made.",
        ],
      },
      {
        title: "Create the invoices of a month",
        image: { name: "invoices" },
        steps: [
          "Open **Invoices**, choose the month and tap **Create invoices**.",
          "Check the total and confirm. Doing it twice does not make a second invoice.",
        ],
      },
      {
        title: "Receive money, give a receipt",
        image: { name: "payment", phone: true },
        steps: [
          "Tap **Record payment** and find the student.",
          "Enter the amount paid. The page shows which months it covers.",
          "Choose the payment method, tap **Record**, then **Yes, record it**.",
          "Print the receipt (A5 or 80 mm) or send it to the parent on WhatsApp.",
        ],
        note: "Money goes to the oldest invoice first. Anything extra is kept for the next one.",
      },
      {
        title: "Who owes, and reminders",
        image: { name: "outstanding" },
        steps: [
          "Open **Outstanding**. Filter by class or by months overdue.",
          "Tap **Remind**. A prepared message appears; change it if you like.",
          "Tap **Open WhatsApp**, then send it there yourself.",
        ],
      },
      {
        title: "Something went wrong",
        steps: [
          "A wrong payment is not deleted: the administrator **cancels** it on the receipt and writes why.",
          "The receipt number stays, marked as cancelled.",
          "Then record the correct payment.",
        ],
      },
      {
        title: "Reports",
        steps: ["**Fee reports**: daily, by period and by class. All can be downloaded to Excel."],
      },
    ],
  },
  {
    id: "teacher",
    title: "Teacher: attendance and grades",
    topics: [
      {
        title: "Attendance every day",
        image: { name: "attendance", phone: true },
        steps: [
          "**Dashboard** → tap the button of your class.",
          "Everyone starts as **Present**. Change only those who are absent, late or excused.",
          "Tap **Save attendance**.",
          "Next to an absent student you can tap **Tell the parent**.",
        ],
        note: "A teacher can take today only. The administrator corrects earlier days.",
      },
      {
        title: "Enter grades",
        image: { name: "grades" },
        steps: [
          "Open **Grades** and choose the subject and class.",
          "Type each score in its place. It is saved by itself.",
          "When you are done, tap **Submit**. After that you cannot change anything until the administration returns it.",
        ],
        note: "If the internet drops, do not close the page. What you typed stays and is saved when the connection is back.",
      },
    ],
  },
  {
    id: "results",
    title: "Administrator: results and communication",
    topics: [
      {
        title: "Publish grades",
        steps: [
          "**Grades** shows how far each subject is.",
          "Open a submitted subject and check it. If something is wrong, tap **Return to the teacher**.",
          "Tap **Publish**. Parents and students can see it now.",
        ],
      },
      {
        title: "Report cards",
        image: { name: "cards" },
        steps: [
          "Open **Report cards** and choose the term and class.",
          "Add comments if you like, then tap **Print all cards**.",
          "For a PDF, choose **Save as PDF** in the print window.",
        ],
        note: "A card shows published grades only.",
      },
      {
        title: "Announcements and messages",
        steps: [
          "**Announcements**: write to everyone, staff, parents, students or one class.",
          "**WhatsApp messages**: change the prepared texts and see who was written to.",
        ],
      },
      {
        title: "End of the year",
        steps: [
          "Create the new year, copy last year's classes and make it the active year.",
          "**Promotion**: choose for each class who moves up, repeats or graduates.",
        ],
      },
      {
        title: "Take your school's data with you",
        steps: ["**Export data**: students, parents, fees, grades and attendance, all as Excel. Keep the files in a safe place."],
      },
    ],
  },
  {
    id: "family",
    title: "Parents and students",
    topics: [
      {
        title: "What you can see",
        image: { name: "parent", phone: true },
        steps: [
          "**Dashboard**: your children, their latest grades, attendance, fees and the school's announcements.",
          "Tap any line for the details.",
          "**Grades** → **Report card**: print it there or keep it as a PDF.",
        ],
        note: "You can see only your own children. If something is wrong, contact the school.",
      },
    ],
  },
];
