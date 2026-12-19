-- DropIndex
DROP INDEX "race_results_race_id_position_key";

-- CreateTable
CREATE TABLE "race_result_revisions" (
    "id" TEXT NOT NULL,
    "race_id" TEXT NOT NULL,
    "user_id" TEXT,
    "reason" TEXT,
    "results" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "race_result_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_race_result_revisions_race" ON "race_result_revisions"("race_id");

-- CreateIndex
CREATE UNIQUE INDEX "race_results_race_id_horse_id_key" ON "race_results"("race_id", "horse_id");

-- AddForeignKey
ALTER TABLE "race_result_revisions" ADD CONSTRAINT "race_result_revisions_race_id_fkey" FOREIGN KEY ("race_id") REFERENCES "races"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "race_result_revisions" ADD CONSTRAINT "race_result_revisions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

