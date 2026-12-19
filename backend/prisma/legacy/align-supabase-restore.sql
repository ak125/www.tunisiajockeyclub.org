-- Aligne une copie restaurée de l'ancienne base Supabase (sauvegarde du 18/12/2026)
-- sur le schéma Prisma (migration 0_init), sans perte de données.
-- Généré par `prisma migrate diff`, puis les DROP TABLE des 4 tables héritées
-- (tournaments, tournament_participants, tournament_results, leaderboard) ont été retirés :
-- elles restent en place, hors Prisma, sans leurs clés étrangères.
-- Usage : voir docs/DEMARRAGE.md, scénario « base restaurée ». Ne pas lancer sur une base créée par 0_init.
BEGIN;
-- DropForeignKey
ALTER TABLE "horses" DROP CONSTRAINT "horses_owner_id_fkey";

-- DropForeignKey
ALTER TABLE "horses" DROP CONSTRAINT "horses_trainer_id_fkey";

-- DropForeignKey
ALTER TABLE "jockeys" DROP CONSTRAINT "jockeys_user_id_fkey";

-- DropForeignKey
ALTER TABLE "leaderboard" DROP CONSTRAINT "leaderboard_horse_id_fkey";

-- DropForeignKey
ALTER TABLE "leaderboard" DROP CONSTRAINT "leaderboard_tournament_id_fkey";

-- DropForeignKey
ALTER TABLE "owners" DROP CONSTRAINT "owners_user_id_fkey";

-- DropForeignKey
ALTER TABLE "race_entries" DROP CONSTRAINT "race_entries_horse_id_fkey";

-- DropForeignKey
ALTER TABLE "race_entries" DROP CONSTRAINT "race_entries_jockey_id_fkey";

-- DropForeignKey
ALTER TABLE "race_entries" DROP CONSTRAINT "race_entries_owner_id_fkey";

-- DropForeignKey
ALTER TABLE "race_entries" DROP CONSTRAINT "race_entries_race_id_fkey";

-- DropForeignKey
ALTER TABLE "race_entries" DROP CONSTRAINT "race_entries_trainer_id_fkey";

-- DropForeignKey
ALTER TABLE "race_results" DROP CONSTRAINT "race_results_horse_id_fkey";

-- DropForeignKey
ALTER TABLE "race_results" DROP CONSTRAINT "race_results_jockey_id_fkey";

-- DropForeignKey
ALTER TABLE "race_results" DROP CONSTRAINT "race_results_race_id_fkey";

-- DropForeignKey
ALTER TABLE "races" DROP CONSTRAINT "races_racecourse_id_fkey";

-- DropForeignKey
ALTER TABLE "sessions" DROP CONSTRAINT "sessions_user_id_fkey";

-- DropForeignKey
ALTER TABLE "tournament_participants" DROP CONSTRAINT "tournament_participants_horse_id_fkey";

-- DropForeignKey
ALTER TABLE "tournament_participants" DROP CONSTRAINT "tournament_participants_tournament_id_fkey";

-- DropForeignKey
ALTER TABLE "tournament_results" DROP CONSTRAINT "tournament_results_participant_id_fkey";

-- DropForeignKey
ALTER TABLE "tournament_results" DROP CONSTRAINT "tournament_results_race_id_fkey";

-- DropForeignKey
ALTER TABLE "tournament_results" DROP CONSTRAINT "tournament_results_tournament_id_fkey";

-- DropForeignKey
ALTER TABLE "trainers" DROP CONSTRAINT "trainers_user_id_fkey";

-- AlterTable
ALTER TABLE "horses" DROP CONSTRAINT "horses_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "name" SET DATA TYPE TEXT,
ALTER COLUMN "registration_number" SET DATA TYPE TEXT,
ALTER COLUMN "sex" SET DATA TYPE TEXT,
ALTER COLUMN "color" SET DATA TYPE TEXT,
ALTER COLUMN "breed" SET DATA TYPE TEXT,
ALTER COLUMN "sire_name" SET DATA TYPE TEXT,
ALTER COLUMN "dam_name" SET DATA TYPE TEXT,
ALTER COLUMN "owner_id" SET DATA TYPE TEXT,
ALTER COLUMN "trainer_id" SET DATA TYPE TEXT,
ALTER COLUMN "current_rating" SET DATA TYPE DECIMAL(5,2),
ALTER COLUMN "is_active" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET NOT NULL,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "horses_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "jockeys" DROP CONSTRAINT "jockeys_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "user_id" SET DATA TYPE TEXT,
ALTER COLUMN "license_number" SET DATA TYPE TEXT,
ALTER COLUMN "wins" SET NOT NULL,
ALTER COLUMN "places" SET NOT NULL,
ALTER COLUMN "shows" SET NOT NULL,
ALTER COLUMN "is_active" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "jockeys_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "owners" DROP CONSTRAINT "owners_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "user_id" SET DATA TYPE TEXT,
ALTER COLUMN "stable_name" SET DATA TYPE TEXT,
ALTER COLUMN "registration_number" SET DATA TYPE TEXT,
ALTER COLUMN "is_active" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "owners_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "race_entries" DROP CONSTRAINT "race_entries_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "race_id" SET NOT NULL,
ALTER COLUMN "race_id" SET DATA TYPE TEXT,
ALTER COLUMN "horse_id" SET NOT NULL,
ALTER COLUMN "horse_id" SET DATA TYPE TEXT,
ALTER COLUMN "jockey_id" SET DATA TYPE TEXT,
ALTER COLUMN "trainer_id" SET DATA TYPE TEXT,
ALTER COLUMN "owner_id" SET DATA TYPE TEXT,
ALTER COLUMN "scratched" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "race_entries_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "race_results" DROP CONSTRAINT "race_results_pkey",
ADD COLUMN     "weight_carried_kg" DECIMAL(5,2),
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "race_id" SET NOT NULL,
ALTER COLUMN "race_id" SET DATA TYPE TEXT,
ALTER COLUMN "horse_id" SET NOT NULL,
ALTER COLUMN "horse_id" SET DATA TYPE TEXT,
ALTER COLUMN "jockey_id" SET DATA TYPE TEXT,
ALTER COLUMN "disqualified" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "race_results_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "racecourses" DROP CONSTRAINT "racecourses_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "name" SET DATA TYPE TEXT,
ALTER COLUMN "code" SET DATA TYPE TEXT,
ALTER COLUMN "location" SET DATA TYPE TEXT,
ALTER COLUMN "track_type" SET DATA TYPE TEXT,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "racecourses_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "races" DROP CONSTRAINT "races_pkey",
ADD COLUMN     "category" TEXT,
ADD COLUMN     "terrain_state" TEXT,
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "racecourse_id" SET NOT NULL,
ALTER COLUMN "racecourse_id" SET DATA TYPE TEXT,
ALTER COLUMN "name" SET DATA TYPE TEXT,
ALTER COLUMN "race_type" SET DATA TYPE TEXT,
ALTER COLUMN "race_class" SET DATA TYPE TEXT,
ALTER COLUMN "status" SET NOT NULL,
ALTER COLUMN "status" SET DATA TYPE TEXT,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET NOT NULL,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "races_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "sessions" DROP CONSTRAINT "sessions_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "user_id" SET DATA TYPE TEXT,
ALTER COLUMN "session_token" SET DATA TYPE TEXT,
ALTER COLUMN "ip_address" SET DATA TYPE TEXT,
ALTER COLUMN "expires_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "sessions_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "trainers" DROP CONSTRAINT "trainers_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "user_id" SET DATA TYPE TEXT,
ALTER COLUMN "license_number" SET DATA TYPE TEXT,
ALTER COLUMN "specialization" SET DATA TYPE TEXT,
ALTER COLUMN "stable_location" SET DATA TYPE TEXT,
ALTER COLUMN "is_active" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "trainers_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "users" DROP CONSTRAINT "users_pkey",
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "email" SET DATA TYPE TEXT,
ALTER COLUMN "password" SET DATA TYPE TEXT,
ALTER COLUMN "first_name" SET DATA TYPE TEXT,
ALTER COLUMN "last_name" SET DATA TYPE TEXT,
ALTER COLUMN "phone" SET DATA TYPE TEXT,
ALTER COLUMN "role" SET NOT NULL,
ALTER COLUMN "role" SET DATA TYPE TEXT,
ALTER COLUMN "is_active" SET NOT NULL,
ALTER COLUMN "city" SET DATA TYPE TEXT,
ALTER COLUMN "postal_code" SET DATA TYPE TEXT,
ALTER COLUMN "country" SET DATA TYPE TEXT,
ALTER COLUMN "license_number" SET DATA TYPE TEXT,
ALTER COLUMN "created_at" SET NOT NULL,
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET NOT NULL,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3),
ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");

-- CreateTable
CREATE TABLE "rating_history" (
    "id" TEXT NOT NULL,
    "horse_id" TEXT NOT NULL,
    "old_rating" DECIMAL(5,2),
    "new_rating" DECIMAL(5,2) NOT NULL,
    "change_reason" TEXT NOT NULL,
    "race_id" TEXT,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changed_by" TEXT NOT NULL,

    CONSTRAINT "rating_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horse_ratings" (
    "id" TEXT NOT NULL,
    "horse_id" TEXT NOT NULL,
    "rating_value" DECIMAL(5,2) NOT NULL,
    "previous_value" DECIMAL(5,2),
    "rating_type" TEXT NOT NULL,
    "confidence_level" DECIMAL(5,2) NOT NULL DEFAULT 50.0,
    "france_rating" DECIMAL(5,2),
    "uk_rating" DECIMAL(5,2),
    "uae_rating" DECIMAL(5,2),
    "ifha_rating" DECIMAL(5,2),
    "races_analyzed" INTEGER NOT NULL DEFAULT 0,
    "last_race_date" TIMESTAMP(3),
    "adjustment_reason" TEXT,
    "is_validated" BOOLEAN NOT NULL DEFAULT false,
    "validated_by" TEXT,
    "validated_at" TIMESTAMP(3),
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_by" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "horse_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_analyses" (
    "id" TEXT NOT NULL,
    "race_id" TEXT NOT NULL,
    "horse_id" TEXT NOT NULL,
    "rating_id" TEXT,
    "position_finish" INTEGER NOT NULL,
    "lengths_behind" DECIMAL(5,2),
    "weight_carried" DECIMAL(5,2) NOT NULL,
    "terrain_condition" TEXT,
    "race_category" TEXT,
    "distance_meters" INTEGER NOT NULL,
    "weight_adjustment" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "terrain_adjustment" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "course_adjustment" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "class_adjustment" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "performance_rating" DECIMAL(5,2),
    "rating_adjustment" DECIMAL(4,2),
    "analyzed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "analyzed_by" TEXT,
    "analysis_notes" TEXT,
    "validated_at" TIMESTAMP(3),
    "validated_by" TEXT,

    CONSTRAINT "performance_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rating_adjustments" (
    "id" TEXT NOT NULL,
    "horse_rating_id" TEXT NOT NULL,
    "previous_rating" DECIMAL(5,2) NOT NULL,
    "new_rating" DECIMAL(5,2) NOT NULL,
    "adjustment_type" TEXT NOT NULL,
    "race_id" TEXT,
    "reference_horse_id" TEXT,
    "lengths_behind" DECIMAL(5,2),
    "weight_carried" DECIMAL(5,2),
    "distance" INTEGER,
    "notes" TEXT,
    "adjusted_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rating_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "international_references" (
    "id" TEXT NOT NULL,
    "horse_name" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "official_rating" DECIMAL(5,2) NOT NULL,
    "ifha_rating" DECIMAL(5,2),
    "last_update" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "age" INTEGER,
    "last_race_date" TIMESTAMP(3),
    "category" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "international_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rating_conversion_tables" (
    "id" TEXT NOT NULL,
    "tunisia_min" DECIMAL(5,2) NOT NULL,
    "tunisia_max" DECIMAL(5,2) NOT NULL,
    "france_rating" DECIMAL(5,2) NOT NULL,
    "uk_rating" DECIMAL(5,2) NOT NULL,
    "uae_rating" DECIMAL(5,2) NOT NULL,
    "ifha_rating" DECIMAL(5,2) NOT NULL,
    "comment" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rating_conversion_tables_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "international_references_country_idx" ON "international_references"("country");

-- CreateIndex
CREATE INDEX "international_references_official_rating_idx" ON "international_references"("official_rating");

-- CreateIndex
CREATE INDEX "international_references_horse_name_idx" ON "international_references"("horse_name");

-- CreateIndex
CREATE UNIQUE INDEX "international_references_horse_name_country_key" ON "international_references"("horse_name", "country");

-- CreateIndex
CREATE UNIQUE INDEX "jockeys_user_id_key" ON "jockeys"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "owners_user_id_key" ON "owners"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "trainers_user_id_key" ON "trainers"("user_id");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "owners" ADD CONSTRAINT "owners_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trainers" ADD CONSTRAINT "trainers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jockeys" ADD CONSTRAINT "jockeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating_history" ADD CONSTRAINT "rating_history_horse_id_fkey" FOREIGN KEY ("horse_id") REFERENCES "horses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horses" ADD CONSTRAINT "horses_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owners"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horses" ADD CONSTRAINT "horses_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "races" ADD CONSTRAINT "races_racecourse_id_fkey" FOREIGN KEY ("racecourse_id") REFERENCES "racecourses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_entries" ADD CONSTRAINT "race_entries_race_id_fkey" FOREIGN KEY ("race_id") REFERENCES "races"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_entries" ADD CONSTRAINT "race_entries_horse_id_fkey" FOREIGN KEY ("horse_id") REFERENCES "horses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_entries" ADD CONSTRAINT "race_entries_jockey_id_fkey" FOREIGN KEY ("jockey_id") REFERENCES "jockeys"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_entries" ADD CONSTRAINT "race_entries_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_entries" ADD CONSTRAINT "race_entries_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owners"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_results" ADD CONSTRAINT "race_results_race_id_fkey" FOREIGN KEY ("race_id") REFERENCES "races"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_results" ADD CONSTRAINT "race_results_horse_id_fkey" FOREIGN KEY ("horse_id") REFERENCES "horses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_results" ADD CONSTRAINT "race_results_jockey_id_fkey" FOREIGN KEY ("jockey_id") REFERENCES "jockeys"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horse_ratings" ADD CONSTRAINT "horse_ratings_horse_id_fkey" FOREIGN KEY ("horse_id") REFERENCES "horses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_analyses" ADD CONSTRAINT "performance_analyses_race_id_fkey" FOREIGN KEY ("race_id") REFERENCES "races"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_analyses" ADD CONSTRAINT "performance_analyses_horse_id_fkey" FOREIGN KEY ("horse_id") REFERENCES "horses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_analyses" ADD CONSTRAINT "performance_analyses_rating_id_fkey" FOREIGN KEY ("rating_id") REFERENCES "horse_ratings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating_adjustments" ADD CONSTRAINT "rating_adjustments_horse_rating_id_fkey" FOREIGN KEY ("horse_rating_id") REFERENCES "horse_ratings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;
