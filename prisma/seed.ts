/**
 * Seed script — run with `npm run prisma:seed`.
 *
 * Creates a demo user (with a credit grant) and a set of starter templates.
 * Idempotent: uses upserts keyed on natural keys so re-running is safe.
 */
import { PrismaClient } from '@prisma/client';
import { randomBytes, scryptSync } from 'node:crypto';

const prisma = new PrismaClient();

/** Same scrypt scheme the AuthService uses (salt:hash hex). */
function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

const SIGNUP_GRANT = Number(process.env.CREDITS_SIGNUP_GRANT ?? 10);

async function main() {
  const demoEmail = 'demo@congen.dev';

  const user = await prisma.user.upsert({
    where: { email: demoEmail },
    update: {},
    create: {
      email: demoEmail,
      name: 'Demo Creator',
      passwordHash: hashPassword('demo1234'),
      creditBalance: { create: { balance: SIGNUP_GRANT } },
    },
    include: { creditBalance: true },
  });

  console.log(`✔ demo user ${user.email} (credits: ${user.creditBalance?.balance})`);

  const templates = [
    {
      name: 'Educational Explainer',
      description: 'Clear, punchy teaching with a strong hook and stat cards.',
      contentStyle: 'educational',
      tone: 'energetic',
      captionStyle: 'bold_emphasis',
    },
    {
      name: 'Breaking News',
      description: 'Fast, authoritative news-style delivery.',
      contentStyle: 'news',
      tone: 'professional',
      captionStyle: 'pill',
    },
    {
      name: 'Cinematic Story',
      description: 'Emotive storytelling with cinematic pacing and light leaks.',
      contentStyle: 'storytelling',
      tone: 'cinematic',
      captionStyle: 'minimal',
    },
    {
      name: 'Product Hype',
      description: 'High-energy product showcase with kinetic captions.',
      contentStyle: 'product',
      tone: 'energetic',
      captionStyle: 'kinetic',
    },
  ];

  for (const t of templates) {
    // Templates have no natural unique key in the schema; dedupe by name here.
    const existing = await prisma.template.findFirst({ where: { name: t.name } });
    if (existing) {
      await prisma.template.update({ where: { id: existing.id }, data: t });
    } else {
      await prisma.template.create({ data: t });
    }
  }

  console.log(`✔ ${templates.length} templates seeded`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
