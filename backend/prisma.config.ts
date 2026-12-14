import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.sqlite.prisma',
  datasource: {
    // Generate the SQLite Prisma client without opening live financial state.
    url: 'file:./sqlite-prisma-tooling.db',
  },
});
