const databaseUrl = process.env.DATABASE_URL || "";

// Desktop builds generate a SQLite client into prisma/generated so the Postgres
// client used in development is not overwritten.
const { PrismaClient } = require(process.env.PRISMA_CLIENT_MODULE || "@prisma/client");

function createAdapter() {
  if (databaseUrl.startsWith("file:") || databaseUrl.startsWith("libsql:")) {
    const { PrismaLibSql } = require("@prisma/adapter-libsql");
    return new PrismaLibSql({ url: databaseUrl });
  }

  const { PrismaPg } = require("@prisma/adapter-pg");
  return new PrismaPg({ connectionString: databaseUrl });
}

const prisma = new PrismaClient({ adapter: createAdapter() });

module.exports = prisma;
