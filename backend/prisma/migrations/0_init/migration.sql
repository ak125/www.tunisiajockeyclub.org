-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'member',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "avatar_url" TEXT,
    "address" TEXT,
    "city" TEXT,
    "postal_code" TEXT,
    "country" TEXT DEFAULT 'Tunisia',
    "date_of_birth" DATE,
    "license_number" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "racecourses" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "location" TEXT,
    "track_type" TEXT,
    "capacity" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "racecourses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "owners" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "stable_name" TEXT,
    "colors_description" TEXT,
    "registration_number" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "owners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trainers" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "license_number" TEXT NOT NULL,
    "years_experience" INTEGER,
    "specialization" TEXT,
    "stable_location" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trainers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jockeys" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "license_number" TEXT NOT NULL,
    "weight_kg" DECIMAL(5,2),
    "height_cm" INTEGER,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "places" INTEGER NOT NULL DEFAULT 0,
    "shows" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jockeys_pkey" PRIMARY KEY ("id")
);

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
CREATE TABLE "horses" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "registration_number" TEXT NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "sex" TEXT,
    "color" TEXT,
    "breed" TEXT DEFAULT 'Thoroughbred',
    "sire_name" TEXT,
    "dam_name" TEXT,
    "owner_id" TEXT,
    "trainer_id" TEXT,
    "current_rating" DECIMAL(5,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "horses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "races" (
    "id" TEXT NOT NULL,
    "race_number" INTEGER NOT NULL,
    "race_date" DATE NOT NULL,
    "race_time" TIME NOT NULL,
    "racecourse_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "race_type" TEXT,
    "race_class" TEXT,
    "category" TEXT,
    "distance_meters" INTEGER NOT NULL,
    "prize_money" DECIMAL(10,2),
    "conditions" TEXT,
    "terrain_state" TEXT,
    "max_runners" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "races_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "race_entries" (
    "id" TEXT NOT NULL,
    "race_id" TEXT NOT NULL,
    "horse_id" TEXT NOT NULL,
    "jockey_id" TEXT,
    "trainer_id" TEXT,
    "owner_id" TEXT,
    "cloth_number" INTEGER,
    "draw_position" INTEGER,
    "weight_carried_kg" DECIMAL(5,2),
    "odds" DECIMAL(6,2),
    "scratched" BOOLEAN NOT NULL DEFAULT false,
    "scratched_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "race_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "race_results" (
    "id" TEXT NOT NULL,
    "race_id" TEXT NOT NULL,
    "horse_id" TEXT NOT NULL,
    "jockey_id" TEXT,
    "position" INTEGER NOT NULL,
    "time_seconds" DECIMAL(8,2),
    "lengths_behind" DECIMAL(5,2),
    "starting_price" DECIMAL(6,2),
    "weight_carried_kg" DECIMAL(5,2),
    "comments" TEXT,
    "disqualified" BOOLEAN NOT NULL DEFAULT false,
    "disqualification_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "race_results_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_license_number_key" ON "users"("license_number");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_session_token_key" ON "sessions"("session_token");

-- CreateIndex
CREATE INDEX "idx_sessions_user_id" ON "sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "racecourses_code_key" ON "racecourses"("code");

-- CreateIndex
CREATE UNIQUE INDEX "owners_user_id_key" ON "owners"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "owners_registration_number_key" ON "owners"("registration_number");

-- CreateIndex
CREATE UNIQUE INDEX "trainers_user_id_key" ON "trainers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "trainers_license_number_key" ON "trainers"("license_number");

-- CreateIndex
CREATE UNIQUE INDEX "jockeys_user_id_key" ON "jockeys"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "jockeys_license_number_key" ON "jockeys"("license_number");

-- CreateIndex
CREATE UNIQUE INDEX "horses_registration_number_key" ON "horses"("registration_number");

-- CreateIndex
CREATE INDEX "idx_horses_owner_id" ON "horses"("owner_id");

-- CreateIndex
CREATE INDEX "idx_horses_trainer_id" ON "horses"("trainer_id");

-- CreateIndex
CREATE INDEX "idx_races_date" ON "races"("race_date");

-- CreateIndex
CREATE INDEX "idx_races_racecourse" ON "races"("racecourse_id");

-- CreateIndex
CREATE UNIQUE INDEX "races_race_date_racecourse_id_race_number_key" ON "races"("race_date", "racecourse_id", "race_number");

-- CreateIndex
CREATE INDEX "idx_race_entries_race" ON "race_entries"("race_id");

-- CreateIndex
CREATE UNIQUE INDEX "race_entries_race_id_horse_id_key" ON "race_entries"("race_id", "horse_id");

-- CreateIndex
CREATE INDEX "idx_race_results_race" ON "race_results"("race_id");

-- CreateIndex
CREATE UNIQUE INDEX "race_results_race_id_position_key" ON "race_results"("race_id", "position");

-- CreateIndex
CREATE INDEX "international_references_country_idx" ON "international_references"("country");

-- CreateIndex
CREATE INDEX "international_references_official_rating_idx" ON "international_references"("official_rating");

-- CreateIndex
CREATE INDEX "international_references_horse_name_idx" ON "international_references"("horse_name");

-- CreateIndex
CREATE UNIQUE INDEX "international_references_horse_name_country_key" ON "international_references"("horse_name", "country");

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

