-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'Preceptor';

-- AlterTable: Institution
ALTER TABLE "Institution" ADD COLUMN "minAttendancePercent" INTEGER NOT NULL DEFAULT 80;
ALTER TABLE "Institution" ADD CONSTRAINT "Institution_minAttendancePercent_check" CHECK ("minAttendancePercent" >= 0 AND "minAttendancePercent" <= 100);

-- AlterTable: Subject
ALTER TABLE "Subject" ADD COLUMN "isPromotable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Subject" ADD COLUMN "defaultTeacherId" TEXT;
ALTER TABLE "Subject" ADD CONSTRAINT "Subject_defaultTeacherId_fkey" FOREIGN KEY ("defaultTeacherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: Enrollment
ALTER TABLE "Enrollment" ADD COLUMN "firstTermGrade" DECIMAL(4,2),
ADD COLUMN "secondTermGrade" DECIMAL(4,2),
ADD COLUMN "attendancePercent" INTEGER;
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_firstTermGrade_check" CHECK ("firstTermGrade" IS NULL OR ("firstTermGrade" >= 1 AND "firstTermGrade" <= 10));
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_secondTermGrade_check" CHECK ("secondTermGrade" IS NULL OR ("secondTermGrade" >= 1 AND "secondTermGrade" <= 10));
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_attendancePercent_check" CHECK ("attendancePercent" IS NULL OR ("attendancePercent" >= 0 AND "attendancePercent" <= 100));
