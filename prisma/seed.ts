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
        // 兼容模式：不预置任何占位 URL/密钥，直接使用部署环境内置的 Z.AI SDK 配置。
        // （旧版种子预置的死域名 + YOUR_XXX_HERE 占位会让首次请求打到错误上游，出现 405/530）
        baseUrl: '',
        apiKey: '',
        token: '',
        userId: '',
        chatId: '',
        platform: 'zai',
        compatibilityMode: true,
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
