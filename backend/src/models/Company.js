const mongoose = require('../config/mongoose');

const companySchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    website: { type: String, trim: true, maxlength: 200 },
    industry: { type: String, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 30 },
    notes: { type: String, maxlength: 5000 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

companySchema.index({ workspaceId: 1, createdAt: -1 });

module.exports = mongoose.model('Company', companySchema);
