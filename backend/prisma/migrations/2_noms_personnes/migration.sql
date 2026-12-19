-- Identité des personnes licenciées (jockeys, entraîneurs, propriétaires),
-- indépendante d'un éventuel compte du site : un jockey n'a pas forcément
-- d'adresse e-mail ni de compte.

-- AlterTable
ALTER TABLE "owners" ADD COLUMN     "first_name" TEXT,
ADD COLUMN     "last_name" TEXT;

-- AlterTable
ALTER TABLE "trainers" ADD COLUMN     "first_name" TEXT,
ADD COLUMN     "last_name" TEXT;

-- AlterTable
ALTER TABLE "jockeys" ADD COLUMN     "first_name" TEXT,
ADD COLUMN     "last_name" TEXT;

-- Reprise des noms déjà connus par le compte lié.
UPDATE "jockeys" j SET "first_name" = u."first_name", "last_name" = u."last_name"
FROM "users" u WHERE u."id" = j."user_id";
UPDATE "trainers" t SET "first_name" = u."first_name", "last_name" = u."last_name"
FROM "users" u WHERE u."id" = t."user_id";
UPDATE "owners" o SET "first_name" = u."first_name", "last_name" = u."last_name"
FROM "users" u WHERE u."id" = o."user_id";
