// Core model relationships. Feature modules add theirs in backend/modules/*.
/*** import models ***/
const User = require('./User');
const Permission = require('./Permission');
const Role = require('./Role');
const RolePermission = require('./RolePermission');
const UserPermission = require('./UserPermission');
const PermissionCategory = require('./PermissionCategory');
const UserUpload = require('./UserUpload');
const Notification = require('./Notification');
const Client = require('./Client');
const RefreshToken = require('./RefreshToken');
const UserDevice = require('./UserDevice');
const UserTwoFactor = require('./UserTwoFactor');
const AuditLog = require('./AuditLog');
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

RefreshToken.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
UserDevice.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
UserTwoFactor.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
AuditLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

require('../modules').initializeAssociations();

module.exports = { User, Permission, Role, RolePermission, UserPermission, PermissionCategory, UserUpload, Notification, Client, BrandingSettings, RefreshToken, AuditLog };
