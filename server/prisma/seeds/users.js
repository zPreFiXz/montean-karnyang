const bcrypt = require("bcryptjs");

exports.users = [
  {
    email: process.env.ADMIN_EMAIL,
    passwordHash: bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10),
    role: "ADMIN",
    name: "มณเฑียรการยาง",
  },
];
