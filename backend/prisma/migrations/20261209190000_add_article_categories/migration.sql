-- A URL keeps one article and can belong to several observed feed categories.
CREATE TABLE "article_categories" (
    "articleId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    CONSTRAINT "article_categories_pkey" PRIMARY KEY ("articleId", "category"),
    CONSTRAINT "article_categories_articleId_fkey" FOREIGN KEY ("articleId")
      REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "article_categories_category_articleId_idx" ON "article_categories"("category", "articleId");

-- Preserve the legacy category. Earlier overwritten memberships require a replay.
INSERT INTO "article_categories" ("articleId", "category")
SELECT "id", LOWER(BTRIM("category")) FROM "articles"
WHERE "category" IS NOT NULL AND BTRIM("category") <> ''
ON CONFLICT DO NOTHING;
