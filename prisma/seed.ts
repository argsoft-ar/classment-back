// Safety guard: this seed wipes every table. It must run before any other import has side effects.
if (process.env["NODE_ENV"] === "production" && process.env["ALLOW_DEMO_SEED"] !== "true") {
  console.error(
    "Refusing to run the seed with NODE_ENV=production (it deletes all data). " +
      "Set ALLOW_DEMO_SEED=true to override.",
  );
  process.exit(1);
}

import { LevelType, PrismaClient, SubjectRegime, UserRole, UserStatus } from "@prisma/client";
import { hashPassword } from "../src/utils/hash.utils";

const prisma = new PrismaClient();

// Initial credentials — change on first login in production.
const INITIAL_PASSWORDS = {
  superAdmin: "SuperAdmin123!",
  directivo: "Directivo123!",
} as const;

interface SeedSubject {
  name: string;
  yearLevel: number;
  isPromotable: boolean;
}

interface SeedCareer {
  name: string;
  durationYears: number;
  planCode: string;
  planYear: number;
  subjects: SeedSubject[];
}

const INSTITUTION_DATA = {
  name: "Instituto Superior del Libertador",
  // Provisional placeholder: SuperAdmin updates the official CUE from /director/institucion.
  cue: "060000000",
  address: "Lomas de Zamora, Buenos Aires",
  levelType: LevelType.TERTIARY,
  allowsPromotion: true,
  passingGrade: 4,
  promotionGrade: 7,
  minAttendancePercent: 80,
  validateFinalCorrelatives: true,
} as const;

const CAREERS: SeedCareer[] = [
  {
    name: "Profesorado de Educación Primaria",
    durationYears: 4,
    planCode: "RES-4154/07",
    planYear: 2007,
    subjects: [
      // 1° Año (11)
      { name: "Taller de lectura, escritura y oralidad", yearLevel: 1, isPromotable: true },
      { name: "Taller de pensamiento lógico matemático", yearLevel: 1, isPromotable: true },
      { name: "Taller de definición institucional", yearLevel: 1, isPromotable: true },
      { name: "Filosofía", yearLevel: 1, isPromotable: true },
      { name: "Didáctica General", yearLevel: 1, isPromotable: true },
      { name: "Pedagogía", yearLevel: 1, isPromotable: true },
      { name: "Análisis del mundo contemporáneo", yearLevel: 1, isPromotable: true },
      { name: "Psicología del desarrollo y del aprendizaje I", yearLevel: 1, isPromotable: true },
      { name: "Corporeidad y Motricidad", yearLevel: 1, isPromotable: true },
      { name: "Arte y educación", yearLevel: 1, isPromotable: true },
      { name: "Práctica en terreno", yearLevel: 1, isPromotable: true },

      // 2° Año (11)
      { name: "Teorías sociopolíticas y educación", yearLevel: 2, isPromotable: true },
      { name: "Didáctica y currículum de Nivel Primario", yearLevel: 2, isPromotable: false },
      { name: "Psicología del desarrollo y del aprendizaje II", yearLevel: 2, isPromotable: true },
      { name: "Psicología social e institucional", yearLevel: 2, isPromotable: true },
      { name: "Cultura, comunicación y educación", yearLevel: 2, isPromotable: true },
      { name: "Educación artística", yearLevel: 2, isPromotable: true },
      { name: "Didáctica de las Prácticas del Lenguaje y la Literatura I", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de las Ciencias Sociales I", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de las Ciencias Naturales I", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de la Matemática I", yearLevel: 2, isPromotable: false },
      { name: "Práctica en terreno II", yearLevel: 2, isPromotable: true },

      // 3° Año (10)
      { name: "Historia y prospectiva de la educación", yearLevel: 3, isPromotable: true },
      { name: "Políticas, legislación y administración del trabajo escolar", yearLevel: 3, isPromotable: true },
      { name: "Configuraciones culturales del sujeto educativo de Primaria", yearLevel: 3, isPromotable: true },
      { name: "Medios audiovisuales, TIC's y educación", yearLevel: 3, isPromotable: true },
      { name: "Educación Física Escolar", yearLevel: 3, isPromotable: false },
      { name: "Didáctica de Prácticas del Lenguaje y la Literatura II", yearLevel: 3, isPromotable: false },
      { name: "Didáctica de las Ciencias Sociales II", yearLevel: 3, isPromotable: false },
      { name: "Didáctica de las Ciencias Naturales II", yearLevel: 3, isPromotable: false },
      { name: "Didáctica de la Matemática I y II", yearLevel: 3, isPromotable: false },
      { name: "Práctica en terreno III", yearLevel: 3, isPromotable: true },

      // 4° Año (9)
      { name: "Reflexión filosófica de la educación", yearLevel: 4, isPromotable: true },
      { name: "Dimensión ético-política de la praxis docente", yearLevel: 4, isPromotable: false },
      { name: "Pedagogía crítica de las diferencias", yearLevel: 4, isPromotable: false },
      { name: "Ateneo de Prácticas del Lenguaje y de Literatura", yearLevel: 4, isPromotable: true },
      { name: "Ateneo de Ciencias Sociales", yearLevel: 4, isPromotable: true },
      { name: "Ateneo de Ciencias Naturales", yearLevel: 4, isPromotable: true },
      { name: "Ateneo de Matemática", yearLevel: 4, isPromotable: true },
      { name: "Práctica en terreno IV", yearLevel: 4, isPromotable: true },
      { name: "TFO", yearLevel: 4, isPromotable: true },
    ],
  },
  {
    name: "Profesorado de Educación Inicial",
    durationYears: 4,
    planCode: "RES-4154/07",
    planYear: 2007,
    subjects: [
      // 1° Año (11)
      { name: "Taller de lectura, escritura y oralidad", yearLevel: 1, isPromotable: true },
      { name: "Taller de pensamiento lógico matemático", yearLevel: 1, isPromotable: true },
      { name: "Taller de definición institucional", yearLevel: 1, isPromotable: true },
      { name: "Filosofía", yearLevel: 1, isPromotable: true },
      { name: "Didáctica General", yearLevel: 1, isPromotable: true },
      { name: "Pedagogía", yearLevel: 1, isPromotable: true },
      { name: "Análisis del mundo contemporáneo", yearLevel: 1, isPromotable: true },
      { name: "Psicología del desarrollo y del aprendizaje I", yearLevel: 1, isPromotable: true },
      { name: "Corporeidad y Motricidad", yearLevel: 1, isPromotable: true },
      { name: "Educación Temprana", yearLevel: 1, isPromotable: true },
      { name: "Práctica en terreno", yearLevel: 1, isPromotable: true },

      // 2° Año (11)
      { name: "Teorías sociopolíticas y educación", yearLevel: 2, isPromotable: true },
      { name: "Didáctica y currículum de Nivel Inicial", yearLevel: 2, isPromotable: false },
      { name: "Psicología del desarrollo y del aprendizaje II", yearLevel: 2, isPromotable: true },
      { name: "Psicología social e institucional", yearLevel: 2, isPromotable: true },
      { name: "Cultura, comunicación y educación", yearLevel: 2, isPromotable: true },
      { name: "Educación Plástica", yearLevel: 2, isPromotable: true },
      { name: "Didáctica de las Prácticas del Lenguaje y la Literatura I", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de las Ciencias Sociales I", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de las Ciencias Naturales I", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de la Matemática I", yearLevel: 2, isPromotable: false },
      { name: "Práctica en terreno II", yearLevel: 2, isPromotable: true },

      // 3° Año (12)
      { name: "Historia y prospectiva de la educación", yearLevel: 3, isPromotable: false },
      { name: "Políticas, legislación y administración del trabajo escolar", yearLevel: 3, isPromotable: true },
      { name: "Juego de Desarrollo Infantil", yearLevel: 3, isPromotable: true },
      { name: "Medios audiovisuales, TIC's y educación", yearLevel: 3, isPromotable: true },
      { name: "Educación Musical", yearLevel: 3, isPromotable: false },
      { name: "Educación Física Escolar", yearLevel: 3, isPromotable: false },
      { name: "Producción de materiales y objetos lúdicos", yearLevel: 3, isPromotable: false },
      { name: "Taller de Literatura Infantil", yearLevel: 3, isPromotable: true },
      { name: "Taller de Ciencias Sociales", yearLevel: 3, isPromotable: true },
      { name: "Taller de Ciencias Naturales", yearLevel: 3, isPromotable: true },
      { name: "Taller de Matemática", yearLevel: 3, isPromotable: true },
      { name: "Práctica en terreno III", yearLevel: 3, isPromotable: true },

      // 4° Año (10)
      { name: "Reflexión filosófica de la educación", yearLevel: 4, isPromotable: true },
      { name: "Dimensión ético-política de la praxis docente", yearLevel: 4, isPromotable: false },
      { name: "Educación en y para la Salud", yearLevel: 4, isPromotable: false },
      { name: "Pedagogía crítica de las diferencias", yearLevel: 4, isPromotable: false },
      { name: "Ateneo de Prácticas del Lenguaje y de Literatura", yearLevel: 4, isPromotable: true },
      { name: "Ateneo de la Naturaleza y Sociedad", yearLevel: 4, isPromotable: true },
      { name: "Ateneo de las Nuevas Experiencias Estéticas", yearLevel: 4, isPromotable: true },
      { name: "Ateneo de Matemática", yearLevel: 4, isPromotable: true },
      { name: "Práctica en terreno IV", yearLevel: 4, isPromotable: true },
      { name: "TFO", yearLevel: 4, isPromotable: true },
    ],
  },
  {
    name: "Profesorado de Educación Física",
    durationYears: 4,
    planCode: "RES-2432/09",
    planYear: 2009,
    subjects: [
      // 1° Año (13)
      { name: "Taller de lectura, escritura y oralidad", yearLevel: 1, isPromotable: true },
      { name: "Taller de educación corporal y motriz", yearLevel: 1, isPromotable: true },
      { name: "Psicología del desarrollo y el aprendizaje I", yearLevel: 1, isPromotable: true },
      { name: "Didáctica de las prácticas gimnásticas I", yearLevel: 1, isPromotable: true },
      { name: "Didáctica de las prácticas acuáticas", yearLevel: 1, isPromotable: true },
      { name: "Didáctica de las prácticas lúdicas", yearLevel: 1, isPromotable: true },
      { name: "Anatomía funcional", yearLevel: 1, isPromotable: true },
      { name: "Historia de la Educación Física en Latinoamérica y Argentina", yearLevel: 1, isPromotable: true },
      { name: "Filosofía", yearLevel: 1, isPromotable: true },
      { name: "Didáctica general", yearLevel: 1, isPromotable: true },
      { name: "Pedagogía", yearLevel: 1, isPromotable: true },
      { name: "Análisis del mundo contemporáneo", yearLevel: 1, isPromotable: true },
      { name: "Práctica en terreno", yearLevel: 1, isPromotable: true },

      // 2° Año (11)
      { name: "Psicología del desarrollo y el aprendizaje II", yearLevel: 2, isPromotable: true },
      { name: "Didáctica de las Prácticas Gimnásticas II", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de las Prácticas de la Recreación Participativa", yearLevel: 2, isPromotable: true },
      { name: "Didáctica de las Prácticas Deportivas I", yearLevel: 2, isPromotable: true },
      { name: "Didáctica de las Prácticas Atléticas", yearLevel: 2, isPromotable: true },
      { name: "Fisiología de la motricidad", yearLevel: 2, isPromotable: false },
      { name: "Didáctica de las Prácticas en la Naturaleza y al Aire Libre I", yearLevel: 2, isPromotable: true },
      {
        name: "Didáctica y Currículum de la Educación Física del Nivel Inicial y del Nivel Primario",
        yearLevel: 2,
        isPromotable: false,
      },
      { name: "T.F.O.", yearLevel: 2, isPromotable: true },
      { name: "Teorías sociopolíticas y educación", yearLevel: 2, isPromotable: false },
      { name: "Práctica en terreno II", yearLevel: 2, isPromotable: true },

      // 3° Año (10)
      { name: "Configuraciones culturales del sujeto educativo", yearLevel: 3, isPromotable: true },
      { name: "Didáctica de las Prácticas Gimnásticas III", yearLevel: 3, isPromotable: false },
      { name: "Didáctica de las Prácticas Deportivas II", yearLevel: 3, isPromotable: true },
      { name: "Didáctica de las Prácticas en la Naturaleza y al Aire Libre II", yearLevel: 3, isPromotable: true },
      { name: "Metodología de la Investigación en Educación Física", yearLevel: 3, isPromotable: true },
      { name: "Análisis de las Acciones Motrices", yearLevel: 3, isPromotable: false },
      {
        name: "Didáctica de la Educación Física del Nivel Secundario y de otros ámbitos educativos",
        yearLevel: 3,
        isPromotable: false,
      },
      { name: "T.F.O.", yearLevel: 3, isPromotable: true },
      { name: "Historia, Política y Legislación Educativa", yearLevel: 3, isPromotable: false },
      { name: "Práctica en terreno III", yearLevel: 3, isPromotable: true },

      // 4° Año (9)
      { name: "Pedagogía crítica de la diferencia", yearLevel: 4, isPromotable: false },
      { name: "Didáctica de las Prácticas Gimnásticas Especiales", yearLevel: 4, isPromotable: false },
      { name: "Didáctica de las Prácticas Deportivas III", yearLevel: 4, isPromotable: true },
      { name: "Antropología y Sociología del Cuerpo", yearLevel: 4, isPromotable: false },
      { name: "Didáctica del Entrenamiento", yearLevel: 4, isPromotable: false },
      { name: "T.F.O.", yearLevel: 4, isPromotable: true },
      { name: "Reflexión filosófica de la educación", yearLevel: 4, isPromotable: true },
      { name: "Dimensión ético-política de la praxis docente", yearLevel: 4, isPromotable: true },
      { name: "Práctica en terreno IV", yearLevel: 4, isPromotable: true },
    ],
  },
];

async function clearDatabase(): Promise<void> {
  // FK-safe deletion order
  await prisma.enrollment.deleteMany();
  await prisma.offering.deleteMany();
  await prisma.enrollmentPeriod.deleteMany();
  await prisma.academicRecord.deleteMany();
  await prisma.studentCareer.deleteMany();
  await prisma.correlativeRule.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.studyPlan.deleteMany();
  await prisma.career.deleteMany();
  await prisma.user.deleteMany();
  await prisma.institution.deleteMany();
}

async function main(): Promise<void> {
  console.log("🌱 Seeding Classment — Instituto Superior del Libertador (clean official DB)...");

  await clearDatabase();

  const institution = await prisma.institution.create({
    data: INSTITUTION_DATA,
  });

  const [superAdminPassword, directivoPassword] = await Promise.all([
    hashPassword(INITIAL_PASSWORDS.superAdmin),
    hashPassword(INITIAL_PASSWORDS.directivo),
  ]);

  await prisma.user.createMany({
    data: [
      {
        email: "superadmin@libertador.edu.ar",
        dni: "10000001",
        firstName: "Administrador",
        lastName: "Classment",
        role: UserRole.SuperAdmin,
        status: UserStatus.ACTIVE,
        password: superAdminPassword,
      },
      {
        email: "directivo@libertador.edu.ar",
        dni: "20000001",
        firstName: "Nicolás",
        lastName: "Wasilykone",
        role: UserRole.Directivo,
        status: UserStatus.ACTIVE,
        password: directivoPassword,
      },
    ],
  });

  let totalSubjects = 0;
  let totalPromotable = 0;
  let totalFinal = 0;
  const careerSummaries: string[] = [];

  for (const careerData of CAREERS) {
    const career = await prisma.career.create({
      data: {
        name: careerData.name,
        durationYears: careerData.durationYears,
        isActive: true,
        studyPlans: {
          create: {
            code: careerData.planCode,
            year: careerData.planYear,
            isActive: true,
          },
        },
      },
      include: { studyPlans: true },
    });

    const plan = career.studyPlans[0];
    if (!plan) {
      throw new Error(`Missing study plan for ${careerData.name}`);
    }

    await prisma.subject.createMany({
      data: careerData.subjects.map((subject) => ({
        studyPlanId: plan.id,
        name: subject.name,
        yearLevel: subject.yearLevel,
        regime: SubjectRegime.ANNUAL,
        isPromotable: subject.isPromotable,
        isActive: true,
      })),
    });

    const count = careerData.subjects.length;
    const promotableCount = careerData.subjects.filter((s) => s.isPromotable).length;
    const finalCount = count - promotableCount;

    totalSubjects += count;
    totalPromotable += promotableCount;
    totalFinal += finalCount;

    careerSummaries.push(
      `   - ${careerData.name} (${careerData.planCode}): ${count} subjects (${promotableCount} promotable, ${finalCount} final obligatorio)`,
    );
  }

  console.log("✅ Official seed completed");
  console.log(`   Institution: ${institution.name} (CUE placeholder: ${institution.cue})`);
  console.log(`   Users: 2 (SuperAdmin: superadmin@libertador.edu.ar, Directivo: directivo@libertador.edu.ar)`);
  console.log(`   Careers: ${CAREERS.length}`);
  for (const line of careerSummaries) console.log(line);
  console.log(`   Total subjects: ${totalSubjects} (${totalPromotable} promotable, ${totalFinal} final obligatorio)`);
  console.log("   Correlatives: 0");
}

main()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
