const mongoose = require('../config/mongoose');

const TENANT_FIELD = 'workspaceId';

/**
 * Tenant-scoped data access. Every method requires a workspaceId and injects it
 * into the query, so route handlers never scope their own queries.
 *
 * Methods return Mongoose queries (not awaited), so callers may chain
 * .sort(), .select(), .lean(), .limit() and so on.
 */
class BaseRepository {
  constructor(model) {
    this.model = model;
  }

  _scope(workspaceId, filter = {}) {
    if (!workspaceId) {
      // Fail loudly: an undefined tenant must never widen a query.
      throw new Error(`${this.model.modelName}: workspaceId is required for tenant-scoped queries`);
    }
    // workspaceId is spread last so a caller-supplied filter can never override it.
    return { ...filter, [TENANT_FIELD]: workspaceId };
  }

  // Removes fields that must never be changed through an update (tenant, _id).
  _sanitizeUpdate(update = {}) {
    const clean = { ...update };
    delete clean[TENANT_FIELD];
    delete clean._id;

    for (const operator of ['$set', '$setOnInsert', '$unset']) {
      if (clean[operator]) {
        clean[operator] = { ...clean[operator] };
        delete clean[operator][TENANT_FIELD];
        delete clean[operator]._id;
      }
    }
    return clean;
  }

  find(workspaceId, filter = {}) {
    return this.model.find(this._scope(workspaceId, filter));
  }

  findOne(workspaceId, filter = {}) {
    return this.model.findOne(this._scope(workspaceId, filter));
  }

  findById(workspaceId, id) {
    return this.model.findOne(this._scope(workspaceId, { _id: id }));
  }

  count(workspaceId, filter = {}) {
    return this.model.countDocuments(this._scope(workspaceId, filter));
  }

  create(workspaceId, data) {
    return this.model.create({ ...data, [TENANT_FIELD]: workspaceId });
  }

  updateById(workspaceId, id, update) {
    return this.model.findOneAndUpdate(
      this._scope(workspaceId, { _id: id }),
      this._sanitizeUpdate(update),
      { new: true, runValidators: true }
    );
  }

  // Insert-or-update keyed by filter. workspaceId comes from the filter equality, so it is set on insert.
  upsert(workspaceId, filter, set) {
    return this.model.findOneAndUpdate(
      this._scope(workspaceId, filter),
      { $set: this._sanitizeUpdate(set) },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
  }

  // Aggregations do not auto-cast ids, so the tenant match is built with an explicit ObjectId.
  aggregate(workspaceId, pipeline) {
    this._scope(workspaceId);
    const match = { $match: { [TENANT_FIELD]: new mongoose.Types.ObjectId(String(workspaceId)) } };
    return this.model.aggregate([match, ...pipeline]);
  }

  deleteById(workspaceId, id) {
    return this.model.findOneAndDelete(this._scope(workspaceId, { _id: id }));
  }
}

module.exports = BaseRepository;
