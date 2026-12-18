import AdminActivity from '../models/admin-activity.model.js';

export async function logAdminActivity(adminId, action, description, relatedRecordId = null) {
  return AdminActivity.create({ admin: adminId, action, description, relatedRecordId });
}
