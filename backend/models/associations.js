// Core model relationships. Feature modules add theirs in backend/modules/*.
/*** import models ***/
const User = require('./User');
const Permission = require('./Permission');
const Role = require('./Role');
const RolePermission = require('./RolePermission');
const UserPermission = require('./UserPermission');
const PermissionCategory = require('./PermissionCategory');
const Device = require('./Device');
const UserUpload = require('./UserUpload');
const Activity = require('./Activity');
const Notification = require('./Notification');
const Client = require('./Client');
const Company = require('./Company');
const BrandingSettings = require('./BrandingSettings');

//#region default relationships
Role.hasMany(User, {
    foreignKey: 'role_id',
    as: 'roles',
    allowNull: true,
});
User.belongsTo(Role, {
    foreignKey: 'role_id',
    as: 'roles',
    allowNull: true,
});

UserUpload.hasOne(User, {
    foreignKey: 'upload_id',
    as: 'url',
});
User.belongsTo(UserUpload, {
    foreignKey: 'upload_id',
    as: 'url',
});

User.hasMany(Device, {
    foreignKey: 'user_id',
    as: 'devices',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
});
Device.belongsTo(User, {
    foreignKey: 'user_id',
    as: 'devices',
});

PermissionCategory.hasMany(Permission, {
    foreignKey: 'category_id',
});
Permission.belongsTo(PermissionCategory, {
    foreignKey: 'category_id',
});

User.belongsToMany(Permission, { through: UserPermission, foreignKey: 'user_id' });
Permission.belongsToMany(User, { through: UserPermission, foreignKey: 'permission_id' });

Role.belongsToMany(Permission, { through: RolePermission, foreignKey: 'role_id' });
Permission.belongsToMany(Role, { through: RolePermission, foreignKey: 'permission_id' });

User.hasMany(User, {
    foreignKey: 'added_by',
});

User.hasMany(User, {
    foreignKey: 'updated_by',
});

User.hasMany(Role, {
    foreignKey: 'added_by',
});

User.hasMany(Role, {
    foreignKey: 'updated_by',
});

User.hasMany(RolePermission, {
    foreignKey: 'added_by',
});

User.hasMany(UserPermission, {
    foreignKey: 'added_by',
});

User.hasMany(Activity, {
    foreignKey: 'added_by',
});
Activity.belongsTo(User, {
    foreignKey: 'added_by',
});

Role.hasMany(Role, {
    foreignKey: {
        name: 'parent',
        allowNull: true,
    },
});

User.hasMany(Notification, {
    foreignKey: 'from_user',
    as: 'from',
});
User.hasMany(Notification, {
    foreignKey: 'to_user',
    as: 'to',
});
Notification.belongsTo(User, {
    foreignKey: 'from_user',
    as: 'from',
});
Notification.belongsTo(User, {
    foreignKey: 'to_user',
    as: 'to',
});

Client.hasMany(Company, {
    foreignKey: 'record_client_id',
    as: 'ClientCompany',
});
Company.belongsTo(Client, {
    foreignKey: 'record_client_id',
    as: 'ClientCompany',
});

Company.hasMany(User, {
    foreignKey: 'record_company_id',
    as: 'CompanyUser',
});
User.belongsTo(Company, {
    foreignKey: 'record_company_id',
    as: 'CompanyUser',
});

Client.hasMany(User, {
    foreignKey: 'record_client_id',
    as: 'ClientUser',
});
User.belongsTo(Client, {
    foreignKey: 'record_client_id',
    as: 'ClientUser',
});

Client.hasMany(Role, {
    foreignKey: 'record_client_id',
    as: 'ClientRole',
});
Role.belongsTo(Client, {
    foreignKey: 'record_client_id',
    as: 'ClientRole',
});

User.hasMany(Company, {
    foreignKey: 'added_by',
    as: 'AddedByCompany',
});
Company.belongsTo(User, {
    foreignKey: 'added_by',
    as: 'AddedByCompany',
});
User.hasMany(Company, {
    foreignKey: 'updated_by',
    as: 'UpdatedByCompany',
});
Company.belongsTo(User, {
    foreignKey: 'updated_by',
    as: 'UpdatedByCompany',
});

User.hasMany(Client, {
    foreignKey: 'added_by',
    as: 'AddedByClient',
});
Client.belongsTo(User, {
    foreignKey: 'added_by',
    as: 'AddedByClient',
});
User.hasMany(Client, {
    foreignKey: 'updated_by',
    as: 'UpdatedByClient',
});
Client.belongsTo(User, {
    foreignKey: 'updated_by',
    as: 'UpdatedByClient',
});

require('../modules').initializeAssociations();

module.exports = { User, Permission, Role, RolePermission, UserPermission, PermissionCategory, Device, UserUpload, Activity, Notification, Client, Company, BrandingSettings };
