// Creates the platform Super Admin (and its home workspace). Safe to run more than once.
// Usage: SUPERADMIN_EMAIL=you@example.com SUPERADMIN_PASSWORD='a-long-password' npm run seed:superadmin
const bcrypt = require('bcryptjs');
const mongoose = require('../src/config/mongoose');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Workspace = require('../src/models/Workspace');
const { ROLES } = require('../src/constants/roles');

async function main() {
  const email = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SUPERADMIN_PASSWORD || '';
  if (!email || password.length < 10 || password.length > 72) {
    throw new Error('Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD (10 to 72 characters).');
  }

  await connectDB();

  if (await User.exists({ email })) {
    console.log(`A user with ${email} already exists. Nothing to do.`);
    return;
  }

  const userId = new mongoose.Types.ObjectId();
  const workspace = await Workspace.create({
    name: 'Tracleads Platform',
    ownerId: userId,
    subscriptionStatus: 'active',
    trialEndsAt: new Date(),
  });
  await User.create({
    _id: userId,
    workspaceId: workspace._id,
    name: 'Super Admin',
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: ROLES.SUPER_ADMIN,
    emailVerified: true,
  });
  console.log(`Super Admin created: ${email}`);
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
