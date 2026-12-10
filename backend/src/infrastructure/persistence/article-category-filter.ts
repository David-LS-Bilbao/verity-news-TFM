import { Prisma } from '@prisma/client';

function categoryNames(category: string): string[] {
  const normalized = category.trim().toLowerCase();
  return normalized === 'ciencia-tecnologia'
    ? ['ciencia', 'tecnologia', 'ciencia-tecnologia'] : [normalized];
}

export function articleCategoryWhere(category?: string): Prisma.ArticleWhereInput {
  if (!category) return {};
  const names = categoryNames(category);
  return { OR: [
    { categoryMemberships: { some: { category: { in: names } } } },
    ...names.map(name => ({ category: { contains: name, mode: 'insensitive' as const } })),
  ] };
}

/** Fixed alias a; every feed/category value remains a bound SQL parameter. */
export function articleCategorySql(category?: string): Prisma.Sql {
  if (!category) return Prisma.sql`TRUE`;
  const names = categoryNames(category);
  const legacy = names.map(name => Prisma.sql`a.category ILIKE ${'%' + name + '%'}`);
  return Prisma.sql`(
    EXISTS (SELECT 1 FROM article_categories c WHERE c."articleId" = a.id AND c.category IN (${Prisma.join(names)}))
    OR (${Prisma.join(legacy, ' OR ')})
  )`;
}
