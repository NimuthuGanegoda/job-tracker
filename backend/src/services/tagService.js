const prisma = require("../prisma");

async function resolveTags(tagNames = []) {
  return Promise.all(
    tagNames.map(async (name) => {
      const existing = await prisma.tag.findFirst({ where: { name } });
      if (existing) return { id: existing.id };
      const created = await prisma.tag.create({ data: { name } });
      return { id: created.id };
    })
  );
}

module.exports = { resolveTags };
