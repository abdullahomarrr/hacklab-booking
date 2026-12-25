-- Users can choose their own display name.
ALTER TABLE "User" ADD COLUMN "nameEdited" BOOLEAN NOT NULL DEFAULT false;

-- Rooms show which building they are in.
ALTER TABLE "Room" ADD COLUMN "building" TEXT;

-- Group membership becomes a table of its own, so it can hold a role and a date.
CREATE TYPE "GroupRole" AS ENUM ('manager', 'member');

ALTER TABLE "Group" ADD COLUMN "createdAt" TIMESTAMP(3);
ALTER TABLE "Group" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "GroupMember" (
    "groupId" UUID NOT NULL,
    "utorid" TEXT NOT NULL,
    "role" "GroupRole" NOT NULL DEFAULT 'member',
    "joinedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMember_pkey" PRIMARY KEY ("groupId", "utorid")
);
CREATE INDEX "GroupMember_utorid_idx" ON "GroupMember"("utorid");
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_utorid_fkey" FOREIGN KEY ("utorid") REFERENCES "User"("utorid") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "GroupMember" ("groupId", "utorid", "role", "joinedAt")
SELECT "A", "B", 'manager'::"GroupRole", NULL::timestamp FROM "_Managers"
UNION ALL
SELECT "A", "B", 'member'::"GroupRole", NULL::timestamp FROM "_Members" m
WHERE NOT EXISTS (SELECT 1 FROM "_Managers" g WHERE g."A" = m."A" AND g."B" = m."B");

-- A group always has a manager from now on. Where nobody was one, everyone in it becomes one.
UPDATE "GroupMember" m SET "role" = 'manager'
WHERE NOT EXISTS (SELECT 1 FROM "GroupMember" o WHERE o."groupId" = m."groupId" AND o."role" = 'manager');

CREATE TABLE "GroupInvite" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "groupId" UUID NOT NULL,
    "invitee" TEXT NOT NULL,
    "invitedByUtorid" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupInvite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GroupInvite_groupId_invitee_key" ON "GroupInvite"("groupId", "invitee");
CREATE INDEX "GroupInvite_invitee_idx" ON "GroupInvite"("invitee");
ALTER TABLE "GroupInvite" ADD CONSTRAINT "GroupInvite_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupInvite" ADD CONSTRAINT "GroupInvite_invitedByUtorid_fkey" FOREIGN KEY ("invitedByUtorid") REFERENCES "User"("utorid") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "GroupInvite" ("groupId", "invitee")
SELECT "A", lower("B") FROM "_Invited" i
WHERE NOT EXISTS (SELECT 1 FROM "GroupMember" m WHERE m."groupId" = i."A" AND m."utorid" = i."B")
ON CONFLICT DO NOTHING;

DROP TABLE "_Managers";
DROP TABLE "_Members";
DROP TABLE "_Invited";

-- Requests go to every approver of the room, so nobody is picked by name any more.
DROP TABLE "_Approvers";

-- Only people with the approver or admin role can approve, so nobody else is listed as the approver of a room.
DELETE FROM "_RoomApprover" USING "User" u WHERE "B" = u."utorid" AND u."role" NOT IN ('approver', 'admin');

-- Hearing about gained and lost room access is one choice now.
UPDATE "User" SET "webhooks" = "webhooks" || jsonb_build_object('ROOM_ACCESS_CHANGED', "webhooks" -> 'ROOM_ACCESS_GRANTED')
WHERE "webhooks" ? 'ROOM_ACCESS_GRANTED';

-- We only send to webhooks of Slack and Discord themselves, so others would look connected but never work.
UPDATE "User" SET "slackWebhook" = NULL WHERE "slackWebhook" NOT LIKE 'https://hooks.slack.com/services/%';
UPDATE "User" SET "discordWebhook" = NULL WHERE "discordWebhook" !~ '^https://(\w+\.)?discord(app)?\.com/api/webhooks/';

-- Bookings no longer need a group, and outlive the group they were made for.
ALTER TABLE "Request" DROP CONSTRAINT "Request_groupId_fkey";
ALTER TABLE "Request" ALTER COLUMN "groupId" DROP NOT NULL;
ALTER TABLE "Request" ADD CONSTRAINT "Request_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Request"
    ADD COLUMN "people" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "decidedByUtorid" TEXT,
    ADD COLUMN "decidedAt" TIMESTAMP(3),
    ADD COLUMN "displacedById" UUID,
    ADD COLUMN "reminderSentAt" TIMESTAMP(3);
ALTER TABLE "Request" ADD CONSTRAINT "Request_decidedByUtorid_fkey" FOREIGN KEY ("decidedByUtorid") REFERENCES "User"("utorid") ON DELETE SET NULL ON UPDATE CASCADE;

-- "endDate" used to hold the start of the last booked hour. It now holds the real end.
UPDATE "Request" SET "endDate" = "endDate" + INTERVAL '1 hour';

CREATE INDEX "Request_roomName_startDate_idx" ON "Request"("roomName", "startDate");
CREATE INDEX "Request_authorUtorid_idx" ON "Request"("authorUtorid");
CREATE INDEX "Request_groupId_idx" ON "Request"("groupId");

CREATE TABLE "Activity" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actorName" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Activity_createdAt_idx" ON "Activity"("createdAt");
