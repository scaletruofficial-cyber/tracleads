const express = require('express');
const c = require('../controllers/crmController');
const activity = require('../controllers/activityController');
const validate = require('../middleware/validate');
const { requirePermission: can } = require('../middleware/permissions');
const v = require('../validators/crmValidators');

// Builds list/get/create/update/delete routes for a resource.
function resourceRouter(crud, schema, { write = 'crm:write', del = 'crm:delete' } = {}) {
  const r = express.Router();
  r.get('/', can('crm:read'), crud.list);
  r.post('/', can(write), validate(schema.create), crud.create);
  r.get('/:id', can('crm:read'), crud.get);
  r.patch('/:id', can(write), validate(schema.update), crud.update);
  r.delete('/:id', can(del), crud.remove);
  return r;
}

const router = express.Router();

const leads = resourceRouter(c.leads, v.lead);
leads.post('/:id/convert', can('crm:write'), validate(v.convertLead), c.convertLead);

router.use('/leads', leads);
router.use('/contacts', resourceRouter(c.contacts, v.contact));
router.use('/companies', resourceRouter(c.companies, v.company));
router.use('/deals', resourceRouter(c.deals, v.deal));
router.use('/tasks', resourceRouter(c.tasks, v.task, { write: 'tasks:write', del: 'tasks:write' }));

// Timeline. Anyone who can read the CRM can read it; logging and editing follow the tasks permission.
const activities = express.Router();
activities.get('/', can('crm:read'), activity.list);
activities.post('/', can('tasks:write'), validate(v.activity.create), activity.create);
activities.patch('/:id', can('tasks:write'), validate(v.activity.update), activity.update);
activities.delete('/:id', can('tasks:write'), activity.remove);
router.use('/activities', activities);

router.get('/calendar', can('crm:read'), c.calendar);

module.exports = router;
