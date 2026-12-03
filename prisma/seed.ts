import { PrismaClient } from '@prisma/client';
import { hashPassword, generateApiKey } from '../src/lib/auth';

const prisma = new PrismaClient();

async function main() {
  // Create default admin
  const existingAdmin = await prisma.admin.findFirst({ where: { username: 'admin' } });
  if (!existingAdmin) {
    await prisma.admin.create({
      data: {
        username: 'admin',
        password: hashPassword('admin123'),
        role: 'superadmin',
      },
    });
    console.log('Created default admin: admin / admin123');
  }

  // Create default SDK config
  const existingConfig = await prisma.sdkConfig.findFirst({ where: { name: 'default' } });
  if (!existingConfig) {
    await prisma.sdkConfig.create({
      data: {
        name: 'default',
        baseUrl: 'https://ww1.910500.xyz/v1',
        apiKey: 'YOUR_SDK_JWT_TOKEN_HERE',
        token: 'YOUR_SDK_JWT_TOKEN_HERE',
        userId: 'YOUR_USER_ID_HERE',
        chatId: 'YOUR_CHAT_ID_HERE',
        platform: 'zai',
        isActive: true,
      },
    });
    console.log('Created default SDK config');
  }

  // Create a demo API key
  const existingKey = await prisma.apiKey.findFirst({ where: { name: '演示密钥' } });
  if (!existingKey) {
    await prisma.apiKey.create({
      data: {
        key: generateApiKey(),
        name: '演示密钥',
        quotaLimit: 0, // unlimited
        quotaUsed: 0,
        rateLimit: 60,
        isActive: true,
      },
    });
    console.log('Created demo API key');
  }

  console.log('Seed completed!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
