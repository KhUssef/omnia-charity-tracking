import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { UserService } from '../user/user.service';
import { User, UserRole } from '../user/entities/user.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const userService = app.get(UserService);

    // Read admin data from CLI args or use sensible defaults
    // Usage: npm run create:admin -- name email password [phone]
    const [, , nameArg, emailArg, passwordArg, phoneArg] = process.argv;
    const name = nameArg || 'Admin';
    const email = emailArg || 'admin@example.com';
    const password = passwordArg || 'admin123';
    const phone = phoneArg;

    // Reuse the employee creation logic but override the role to ADMIN afterwards
    await userService.createEmployee({
      name,
      email,
      password,
      phone,
    });

    // Promote the created user to ADMIN role
    const repo = app.get<Repository<User>>(getRepositoryToken(User));
    const user = await repo.findOne({ where: { email } });
    if (user) {
      user.role = UserRole.ADMIN;
      await repo.save(user);
      console.log('Admin user created/updated:', {
        id: user.id,
        email: user.email,
        role: user.role,
      });
    } else {
      console.log('User was not found after creation.');
    }
  } catch (err) {
    console.error('Failed to create admin user:', err);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
