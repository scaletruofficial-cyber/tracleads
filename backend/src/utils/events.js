const { EventEmitter } = require('events');

// In-process event bus. Decouples session revocation from the Socket.IO layer.
module.exports = new EventEmitter();
