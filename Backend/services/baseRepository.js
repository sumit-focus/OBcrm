const logger = require('../utils/logger');
const tracer = require('../utils/tracer');
const { getTenantFilter } = require('../middleware/tenant');

/**
 * Base Repository Pattern
 * Provides common CRUD operations with automatic tenant isolation
 * Extend in domain services
 */
class BaseRepository {
  constructor(model) {
    this.model = model;
  }

  async create(data, req) {
    const filter = getTenantFilter(req);
    const doc = new this.model({ ...data, ...filter });
    const saved = await doc.save();
    logger.info(`Created ${this.model.modelName}`, { id: saved._id, requestId: tracer.requestId });
    return saved;
  }

  async findById(id, req, projection = null) {
    const filter = getTenantFilter(req);
    const doc = await this.model.findOne({ _id: id, ...filter }, projection);
    if (!doc) throw new Error(`${this.model.modelName} not found`);
    return doc;
  }

  async updateById(id, data, req) {
    const filter = getTenantFilter(req);
    const doc = await this.model.findOneAndUpdate(
      { _id: id, ...filter },
      data,
      { new: true, runValidators: true }
    );
    if (!doc) throw new Error(`${this.model.modelName} not found`);
    logger.info(`Updated ${this.model.modelName}`, { id, requestId: tracer.requestId });
    return doc;
  }

  async deleteById(id, req) {
    const filter = getTenantFilter(req);
    const doc = await this.model.findOneAndDelete({ _id: id, ...filter });
    if (!doc) throw new Error(`${this.model.modelName} not found`);
    logger.info(`Deleted ${this.model.modelName}`, { id, requestId: tracer.requestId });
    return doc;
  }

  async find(filter = {}, req, options = {}) {
    const tenantFilter = getTenantFilter(req);
    const fullFilter = { ...tenantFilter, ...filter };
    return this.model.find(fullFilter, null, options);
  }

  async aggregate(pipeline, req) {
    const tenantFilter = getTenantFilter(req);
    pipeline[0] = { ...pipeline[0], ...tenantFilter };
    return this.model.aggregate(pipeline);
  }
}

module.exports = BaseRepository;

