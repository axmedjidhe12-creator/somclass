# Google Stitch prompts for SOMclass

Paste the first prompt into Google Stitch to get the look and the app shell.
Then paste the screen prompts one at a time in the same project, so every
screen keeps the same style. The words in quotes are the real Somali labels
of the app: keep them as they are.

---

## 1. Main prompt: style and app shell

```
Design a web app called SOMclass: a school management system for Somali-language schools in Jigjiga, Ethiopia. Money is in birr (ETB). One system serves many schools; each school sees only its own data. The interface language is Somali (with an English switch), so use the Somali labels given here exactly.

Users: school admins, teachers, accountants, parents and students. Many use a phone on a slow connection, so design mobile-first, then a desktop version with a sidebar.

Style: calm, soft and friendly, with little decoration and large clear numbers.
Colours, use these exactly:
- Navy #343B58 for the menu panel, table headers and panel title bars, with white text on it.
- Lavender #A5A6F6 with dark text #1F2544 for the main button and selected things. One lavender button per screen; others are white with a thin border.
- Page background #F7F7FE; white #FFFFFF for cards, the top bar and forms; borders #E4E5F2.
- Text #2B3050, muted text #62678A.
- Soft labels in tables, corners 6px: mint #C7FAEC with #0F5C49 (present, paid, active); peach #FBE3C5 with #7A4508 (late, partly paid); pink #FFD3DA with #8E1D31 (absent, debt); light lavender #E9E6FF with #3B3F6B (class, role).
- Dark mode: background #171A2B, cards #20243A, borders #343A58, text #ECEDFA, menu #2B3150, lavender stays #A5A6F6.
The menu is a rounded navy panel beside the page: a white card with the user on top, "Ka bax" at the bottom, and the open page as a white tab, round on the left, that runs into the right edge of the panel.
Font: Geist (fallback Inter), headings 600–700, money and grades in tabular numbers. Corners 10px on buttons and inputs, 14–16px on cards; a thin border before any shadow, shadows only on pop-ups. Every tap target at least 44px high.

App shell (desktop): a left sidebar with the school logo and name at the top, then menu groups:
- "Guud": "Guudmar", "Ardayda", "Waalidiinta"
- "Xaadiriska iyo dhibcaha": "Xaadiriska", "Dhibcaha", "Warqadaha natiijada"
- "Xidhiidhka": "Ogeysiisyada dugsiga", "Fariimaha WhatsApp"
- "Lacagta": "Lacag diiwaangeli", "Lacag-bixinta", "Deynta", "Biilasha", "Warbixinta lacagta"
- "Waxbarashada": "Fasallada", "Maaddooyinka", "Sannad-dugsiyeedka"
- "Maamulka": "Isticmaalayaasha", "Doorarka", "Diiwaanka dhaqdhaqaaqa"
- "Dejinta": "Xogta dugsiga", "Muuqaalka", "Xogtayda"
At the top of the menu panel: the user's avatar, name and role (e.g. "Maamulaha dugsiga"). At its bottom: "Ka bax".
Top bar: page title, search, language switch (SO / EN), light/dark toggle, notifications bell.
On phones the sidebar becomes a slide-out menu, and the most used pages sit in a bottom tab bar.

First screen: the dashboard "Guudmar" of a school admin. Header "Soo dhawoow, Faadumo" and "Guudmar dugsigaaga". A row of 4 stat cards: "Ardayda" 842, "Macallimiinta" 36, "Xaadiriska maanta" 91%, "Deynta" 4,320 ETB. Below: a card "Lacagta bishan" with a bar chart of fees collected per month, a card "Maaddooyin dhibcahoodu maqan yihiin" listing classes and subjects whose grades are missing, and a list of the latest payments with student name, class, amount and date.
```

---

## 2. Screen prompts (one at a time)

### Login

```
Add the login screen of SOMclass in the same style. Centered card with the SOMclass logo, title "Soo gal", fields "Lambarka taleefanka ama email-ka" and "Furaha sirta ah", a primary button "Soo gal", and a link "Furaha ma ilowday?". Language switch SO / EN at the top. On desktop, the left half shows a calm illustration of students in a Somali classroom.
```

### Students list

```
Add the "Ardayda" page. Top: title, a search field, filters "Fasalka" and "Xaaladda", and a primary button "Arday cusub" plus a secondary "Soo geli Excel". A table with photo, name, student number, class, parent's phone, a fee badge ("La bixiyay" green, "Qayb" amber, "Deyn" red) and a row menu. On phones the table becomes a list of cards. Pagination at the bottom.
```

### Student profile

```
Add a student profile page. Header card: photo, full name "Cabdiraxmaan Maxamed Cali", class "Fasalka 6aad B", student number, parent name and phone with a WhatsApp button. Tabs: "Xogta", "Xaadiriska", "Dhibcaha", "Lacagta". Show the "Lacagta" tab: balance owed in large text, a list of invoices with status badges, payment history, and a button "Lacag diiwaangeli".
```

### Attendance (teacher, phone first)

```
Add the attendance sheet for a teacher on a phone. Header: class "Fasalka 4aad A", today's date, and counts present / absent / late. A list of students, each row with name and three large toggle buttons: "Joog" (green), "Maqan" (red), "Daahay" (amber). Everyone starts as "Joog". A sticky bottom button "Kaydi xaadiriska". Show a small offline note when there is no internet.
```

### Record a payment and receipt

```
Add the "Lacag diiwaangeli" page for the accountant. Step 1: search and pick a student. Step 2: show the open invoices of that student with amounts, choose amount and method ("Kaash", "Bangi", "Mobile money"), and a primary button "Diiwaangeli". Then a printable receipt: school logo and name, receipt number, student, class, amount paid, balance left, date, cashier name, and buttons "Daabac" and "U dir WhatsApp".
```

### Grade sheet

```
Add the grade sheet "Dhibcaha" for a teacher. Pick class, subject and term at the top. A spreadsheet-like table: one row per student, columns for each assessment (e.g. "Imtixaanka 1", "Shaqada guriga", "Imtixaanka dhamaadka") with the maximum score in the header, and a computed total and grade. Missing scores are highlighted. Buttons "Kaydi" and "Gudbi". On phones show one student at a time with next/previous.
```

### Parent view (phone)

```
Add the parent's home screen on a phone. Header "Carruurtayda" with a card per child: photo, name, class, today's attendance status, last grade result, and amount owed with a button "Arag faahfaahinta". Below: the latest school announcements "Ogeysiisyada dugsiga". Simple, large text, few choices.
```

### Super Admin: all schools

```
Add the platform page "Dugsiyada" for the Super Admin, who runs every school. Stat cards: "Dugsiyada shaqaynaya", "Isticmaalayaasha shaqaynaya", "Ardayda". A list of schools as cards or table: logo, name, city, number of students, status badge, and a button "Gal dugsiga" that opens that school. When inside a school, show a coloured bar at the top: "Waxaad ku jirtaa Dugsiga Hodan" with a button "Ka bax".
```
