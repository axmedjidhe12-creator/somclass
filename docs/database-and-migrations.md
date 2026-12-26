# Database & migrations

Versioned migrations are the only way to change the schema. The old HTTP sync
endpoints and `sequelize.sync()` at startup were removed.

| Command (in `backend/`) | What it does |
|-------------------------|--------------|
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:status` | List applied and pending migrations |
| `npm run db:rollback` | Revert the last migration |
| `npm run db:seed` | Add or update roles and permissions; create the first admin |

The server refuses to start while a migration is pending.

**`db:rollback` can delete data.** Reverting `0001` drops every table. Take a
backup before migrating or rolling back production.

## Adding a table

1. Create the next numbered file, for example `migrations/0004-fees.js`:

   ```js
   const { DataTypes } = require('sequelize');

   module.exports = {
     async up(db) {
       await db.getQueryInterface().createTable('Subjects', {
         id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
         record_client_id: {
           type: DataTypes.INTEGER,
           allowNull: false,
           references: { model: 'Clients', key: 'id' },
           onDelete: 'RESTRICT',
         },
         code: { type: DataTypes.STRING(20), allowNull: false },
       });
     },
     async down(db) {
       await db.getQueryInterface().dropTable('Subjects');
     },
   };
   ```

2. Add the matching model in `models/`.
3. Add its associations and routes in `modules/school.js`.

Transactions run at `READ COMMITTED` (see `database.js`): MySQL's default locks
gaps between rows and made parallel inserts deadlock.

Never edit a migration that has been applied anywhere. Write table names with the
same capital letters everywhere: Linux servers treat `Users` and `users` as
different tables, Windows does not.

## Seeds

`seeds/` holds reference data and can be run again after every deploy. It never
resets the admin password. A role gets its default permissions only when a
permission is new: after that the Super Admin decides what each role holds, and
seeding again does not add back what they removed. The Super Admin's own role
always gets every permission, and it alone keeps Add, Edit and Delete Role:
seeding takes those from any other role or user.

| File | Contents |
|------|----------|
| `roles.js` | System roles (specification 5.1) |
| `permissions.js` | Permission list and default role mapping (5.2, 5.3) |
| `admin.js` | Platform tenant and first Super Admin |

## Names: specification and code

The specification names tables for a new build. This code keeps the template's:

| Specification | Code |
|---------------|------|
| `schools` | `Clients` |
| `school_id` | `record_client_id` |
| `students.credit_balance` | Sum of `Payments.unallocated` |
| `billing_periods.sequence` | `BillingPeriods.start_date` gives the order |

Client 1 is the SOMclass platform itself, not a school.
