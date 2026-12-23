const mongoose = require('mongoose');

mongoose.set('strictQuery', true);

// API responses expose "id" instead of "_id" and hide the version key.
mongoose.set('toJSON', {
  transform: (doc, ret) => {
    if (ret._id !== undefined) {
      ret.id = String(ret._id);
      delete ret._id;
    }
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose;
