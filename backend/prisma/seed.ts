import { PrismaClient, UserRole, AssignmentType, ValidatorType, ProgressStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  await prisma.notification.deleteMany();
  await prisma.achievement.deleteMany();
  await prisma.pasteAttempt.deleteMany();
  await prisma.studentProgress.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.assignmentValidator.deleteMany();
  await prisma.assignment.deleteMany();
  await prisma.module.deleteMany();
  await prisma.classMember.deleteMany();
  await prisma.class.deleteMany();
  await prisma.linuxSession.deleteMany();
  await prisma.awsResource.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.user.deleteMany();

  const seedPassword = await bcrypt.hash('Siswa123!', 12);
  const guruPassword = await bcrypt.hash('Guru123!', 12);
  const adminPassword = await bcrypt.hash('Admin123!', 12);

  const admin = await prisma.user.create({
    data: {
      id: uuidv4(),
      name: 'Admin SIMAWS',
      email: 'admin@smk.id',
      password: adminPassword,
      role: 'SUPERADMIN',
    },
  });

  const guru1 = await prisma.user.create({
    data: {
      id: uuidv4(),
      name: 'Budi Santoso',
      email: 'guru1@smk.id',
      password: guruPassword,
      role: 'GURU',
    },
  });

  const guru2 = await prisma.user.create({
    data: {
      id: uuidv4(),
      name: 'Siti Rahayu',
      email: 'guru2@smk.id',
      password: guruPassword,
      role: 'GURU',
    },
  });

  const siswa: { id: string; name: string; email: string }[] = [];
  for (let i = 1; i <= 10; i++) {
    const user = await prisma.user.create({
      data: {
        id: uuidv4(),
        name: `Siswa ${i}`,
        email: `siswa${i}@smk.id`,
        password: seedPassword,
        role: 'SISWA',
      },
    });
    siswa.push(user);
  }

  const kelas1 = await prisma.class.create({
    data: {
      id: uuidv4(),
      name: 'Kelas XI TKJ 1',
      code: 'XI-TKJ-1',
      description: 'Kelas XI Jurusan Teknik Komputer dan Jaringan',
      teacherId: guru1.id,
    },
  });

  const kelas2 = await prisma.class.create({
    data: {
      id: uuidv4(),
      name: 'Kelas XII TKJ 1',
      code: 'XII-TKJ-1',
      description: 'Kelas XII Jurusan Teknik Komputer dan Jaringan',
      teacherId: guru2.id,
    },
  });

  for (let i = 0; i < 5; i++) {
    await prisma.classMember.create({
      data: { classId: kelas1.id, userId: siswa[i].id },
    });
  }
  for (let i = 5; i < 10; i++) {
    await prisma.classMember.create({
      data: { classId: kelas2.id, userId: siswa[i].id },
    });
  }

  const modul1 = await prisma.module.create({
    data: {
      id: uuidv4(),
      title: 'Pengenalan Terminal Linux',
      description: 'Mengenal dasar-dasar terminal Linux dan perintah-perintah awal',
      content:
        'Terminal Linux adalah antarmuka berbasis teks yang digunakan untuk berinteraksi dengan sistem operasi Linux. Berbeda dengan antarmuka grafis (GUI) yang menggunakan klik dan drag-and-drop, terminal menggunakan perintah-perintah teks yang diketik oleh pengguna.\n\n' +
        'Dengan menguasai terminal, kamu akan dapat melakukan berbagai tugas seperti navigasi file, manajemen proses, konfigurasi sistem, dan automation. Beberapa perintah dasar yang perlu kamu ketahui antara lain: `pwd` untuk melihat direktori aktif, `ls` untuk menampilkan daftar file, dan `cd` untuk berpindah direktori.\n\n' +
        'Terminal juga memungkinkan kamu untuk menggabungkan beberapa perintah dalam satu baris menggunakan pipe (`|`) dan redirection (`>`, `>>`). Kemampuan ini sangat berguna dalam administrasi sistem dan pengembangan software.',
      level: 1,
      order: 1,
      isPublished: true,
    },
  });

  const modul2 = await prisma.module.create({
    data: {
      id: uuidv4(),
      title: 'Navigasi Direktori Linux',
      description: 'Belajar navigasi direktori menggunakan command line',
      content:
        'Navigasi direktori adalah salah satu keterampilan paling dasar yang harus dikuasai saat bekerja dengan terminal Linux. Struktur direktori di Linux berbentuk hierarki seperti pohon, dimulai dari root (`/`) sebagai direktori paling atas.\n\n' +
        'Perintah `cd` (change directory) digunakan untuk berpindah antar direktori. Contoh: `cd /home/siswa` akan membawamu ke direktori siswa. `cd ..` untuk naik satu level, dan `cd ~` untuk kembali ke home direktori.\n\n' +
        'Perintah `pwd` (print working directory) menampilkan posisi direktori aktif saat ini. Sedangkan `ls` (list) menampilkan isi dari sebuah direktori. Kombinasikan dengan opsi seperti `ls -la` untuk melihat file tersembunyi dan detail lengkap.',
      level: 1,
      order: 2,
      isPublished: true,
      prerequisiteModuleId: modul1.id,
    },
  });

  const modul3 = await prisma.module.create({
    data: {
      id: uuidv4(),
      title: 'Manajemen File Linux',
      description: 'Belajar membuat, mengedit, dan mengelola file di Linux',
      content:
        'Manajemen file adalah kemampuan penting dalam administrasi sistem Linux. Kamu perlu tahu cara membuat, menyalin, memindahkan, dan menghapus file menggunakan terminal.\n\n' +
        'Perintah `touch` digunakan untuk membuat file kosong baru. `cp` untuk menyalin file dari satu lokasi ke lokasi lain. `mv` untuk memindahkan atau mengganti nama file. Dan `rm` untuk menghapus file.\n\n' +
        'Untuk melihat isi file, gunakan `cat` (concatenate) untuk file pendek, `less` atau `more` untuk file panjang, dan `head`/`tail` untuk melihat bagian awal atau akhir file. Editor teks seperti `nano` atau `vim` juga bisa digunakan untuk mengedit file langsung dari terminal.',
      level: 1,
      order: 3,
      isPublished: true,
      prerequisiteModuleId: modul2.id,
    },
  });

  const modul4 = await prisma.module.create({
    data: {
      id: uuidv4(),
      title: 'Pengenalan AWS S3',
      description: 'Mengenal layanan Amazon S3 untuk penyimpanan cloud',
      content:
        'Amazon Simple Storage Service (Amazon S3) adalah layanan penyimpanan objek yang menawarkan skalabilitas, ketersediaan data, keamanan, dan performa terdepan di industri. S3 dirancang untuk menyimpan dan mengambil data dalam jumlah berapa pun dari mana saja.\n\n' +
        'Di S3, data disimpan sebagai objek di dalam bucket. Sebuah bucket adalah wadah untuk objek. Kamu bisa membuat bucket, mengupload file, mengatur permission, dan mengelola siklus hidup objek. S3 sering digunakan untuk backup, hosting file statis, data lake, dan penyimpanan media.\n\n' +
        'S3 memiliki konsistensi read-after-write untuk PUT objek baru dan konsistensi eventual untuk overwrite. Fitur keamanan S3 meliputi bucket policies, IAM policies, ACL, dan enkripsi data.',
      level: 1,
      order: 1,
      isPublished: true,
      classId: kelas1.id,
    },
  });

  const modul5 = await prisma.module.create({
    data: {
      id: uuidv4(),
      title: 'Pengenalan AWS EC2',
      description: 'Belajar tentang Amazon Elastic Compute Cloud',
      content:
        'Amazon Elastic Compute Cloud (Amazon EC2) adalah layanan web yang menyediakan kapasitas komputasi yang aman dan dapat diubah ukurannya di cloud. EC2 memungkinkan kamu untuk menjalankan server virtual (yang disebut instance) di infrastruktur AWS.\n\n' +
        'Dengan EC2, kamu dapat memilih berbagai jenis instance yang dioptimalkan untuk beban kerja tertentu, seperti general purpose, compute optimized, memory optimized, dan storage optimized. Kamu juga bisa memilih sistem operasi, mengatur keamanan dengan security groups, dan mengelola akses melalui key pairs.\n\n' +
        'EC2 mendukung berbagai use case: hosting aplikasi web, pemrosesan data batch, rendering grafis, dan masih banyak lagi. Kamu hanya membayar untuk apa yang kamu gunakan (pay-as-you-go).',
      level: 2,
      order: 1,
      isPublished: true,
      classId: kelas1.id,
      prerequisiteModuleId: modul4.id,
    },
  });

  const modul6 = await prisma.module.create({
    data: {
      id: uuidv4(),
      title: 'IAM Dasar',
      description: 'Memahami Identity and Access Management di AWS',
      content:
        'AWS Identity and Access Management (IAM) adalah layanan yang membantu kamu mengontrol akses ke sumber daya AWS secara aman. Dengan IAM, kamu dapat membuat dan mengelola pengguna, grup, dan kebijakan (policies) untuk menentukan siapa yang memiliki akses ke sumber daya apa.\n\n' +
        'IAM memungkinkan penerapan prinsip least privilege, di mana setiap pengguna hanya diberikan izin minimal yang diperlukan untuk melakukan tugasnya. Komponen utama IAM meliputi: Users (pengguna individual), Groups (kumpulan pengguna), Roles (peran yang dapat diasumsikan), dan Policies (dokumen JSON yang mendefinisikan izin).\n\n' +
        'Policy IAM ditulis dalam format JSON dengan elemen Statement yang terdiri dari Effect (Allow/Deny), Action (tindakan yang diizinkan/ditolak), Resource (sumber daya yang dituju), dan Condition (kondisi tambahan). Memahami IAM sangat penting untuk keamanan di AWS.',
      level: 2,
      order: 2,
      isPublished: true,
      classId: kelas1.id,
      prerequisiteModuleId: modul4.id,
    },
  });

  const assignment1 = await prisma.assignment.create({
    data: {
      id: uuidv4(),
      title: 'Navigasi Dasar',
      description: 'Praktik navigasi direktori menggunakan perintah cd, ls, dan pwd',
      type: 'PRACTICE',
      points: 20,
      isPublished: true,
      classId: kelas1.id,
      moduleId: modul2.id,
    },
  });

  await prisma.assignmentValidator.createMany({
    data: [
      {
        id: uuidv4(),
        type: 'EQUAL',
        targetPath: '/home/siswa/tugas1',
        expectedValue: 'exists',
        hint1: 'Coba buat folder dengan perintah mkdir',
        hint2: 'Gunakan mkdir /home/siswa/tugas1',
        hint3: 'Perintah: mkdir -p /home/siswa/tugas1',
        assignmentId: assignment1.id,
      },
      {
        id: uuidv4(),
        type: 'CONTAINS',
        targetPath: '/home/siswa/tugas1/catatan.txt',
        expectedValue: 'Halo',
        hint1: 'Buat file dengan echo atau touch',
        hint2: 'Coba echo "Halo dunia" > /home/siswa/tugas1/catatan.txt',
        hint3: 'Gunakan echo untuk menulis teks ke file',
        assignmentId: assignment1.id,
      },
      {
        id: uuidv4(),
        type: 'CONTAINS',
        targetPath: '/home/siswa/catatan.txt',
        expectedValue: 'Navigasi',
        hint1: 'Coba buat file catatan.txt di home',
        hint2: 'echo "Belajar Navigasi" > ~/catatan.txt',
        hint3: 'Gunakan perintah echo dan redirect >',
        assignmentId: assignment1.id,
      },
    ],
  });

  const assignment2 = await prisma.assignment.create({
    data: {
      id: uuidv4(),
      title: 'Membuat & Mengelola File',
      description: 'Praktik membuat dan mengelola file menggunakan perintah touch, cp, mv, rm',
      type: 'PRACTICE',
      points: 25,
      isPublished: true,
      classId: kelas1.id,
      moduleId: modul3.id,
    },
  });

  await prisma.assignmentValidator.createMany({
    data: [
      {
        id: uuidv4(),
        type: 'EQUAL',
        targetPath: '/home/siswa/tugas2/proyek.txt',
        expectedValue: 'Ini adalah proyek saya',
        hint1: 'Buat folder tugas2 dulu, lalu buat file proyek.txt',
        hint2: 'mkdir -p ~/tugas2 && echo "Ini adalah proyek saya" > ~/tugas2/proyek.txt',
        hint3: 'Pastikan isi file persis dengan yang diharapkan',
        assignmentId: assignment2.id,
      },
      {
        id: uuidv4(),
        type: 'CONTAINS',
        targetPath: '/home/siswa/tugas2/backup.txt',
        expectedValue: 'proyek',
        hint1: 'Copy file proyek.txt ke backup.txt',
        hint2: 'cp ~/tugas2/proyek.txt ~/tugas2/backup.txt',
        hint3: 'Gunakan perintah cp untuk menyalin file',
        assignmentId: assignment2.id,
      },
      {
        id: uuidv4(),
        type: 'STATUS_CODE',
        targetPath: 'ls /home/siswa/tugas2/ 2>/dev/null | wc -l',
        expectedValue: '2',
        hint1: 'Di folder tugas2 harus ada 2 file',
        hint2: 'Coba ls ~/tugas2/ untuk melihat isinya',
        hint3: 'Pastikan ada file proyek.txt dan backup.txt',
        assignmentId: assignment2.id,
      },
    ],
  });

  const assignment3 = await prisma.assignment.create({
    data: {
      id: uuidv4(),
      title: 'Permission File',
      description: 'Praktik mengubah permission file menggunakan chmod',
      type: 'PRACTICE',
      points: 30,
      isPublished: true,
      classId: kelas1.id,
      moduleId: modul3.id,
    },
  });

  await prisma.assignmentValidator.createMany({
    data: [
      {
        id: uuidv4(),
        type: 'CONTAINS',
        targetPath: '/home/siswa/rahasia.txt',
        expectedValue: '600',
        hint1: 'Buat file rahasia.txt dan atur permissionnya',
        hint2: 'touch ~/rahasia.txt && chmod 600 ~/rahasia.txt',
        hint3: 'Gunakan chmod dengan nilai 600 agar hanya owner yang bisa baca/tulis',
        assignmentId: assignment3.id,
      },
      {
        id: uuidv4(),
        type: 'STATUS_CODE',
        targetPath: 'stat -c "%a" /home/siswa/rahasia.txt 2>/dev/null',
        expectedValue: '600',
        hint1: 'Cek permission file dengan stat',
        hint2: 'Pastikan output stat menunjukkan 600',
        hint3: 'Gunakan chmod untuk mengubah permission',
        assignmentId: assignment3.id,
      },
    ],
  });

  const assignment4 = await prisma.assignment.create({
    data: {
      id: uuidv4(),
      title: 'Challenge: Struktur Folder',
      description: 'Membuat struktur folder yang kompleks sebagai challenge',
      type: 'PRACTICE',
      points: 35,
      isPublished: true,
      classId: kelas1.id,
      moduleId: modul3.id,
    },
  });

  await prisma.assignmentValidator.createMany({
    data: [
      {
        id: uuidv4(),
        type: 'STATUS_CODE',
        targetPath:
          'test -d /home/siswa/proyek && test -d /home/siswa/proyek/src && test -d /home/siswa/proyek/docs && test -d /home/siswa/proyek/test && echo "OK"',
        expectedValue: 'OK',
        hint1: 'Buat folder proyek dengan subfolder src, docs, dan test',
        hint2: 'mkdir -p ~/proyek/src ~/proyek/docs ~/proyek/test',
        hint3: 'Gunakan mkdir -p untuk membuat struktur folder sekaligus',
        assignmentId: assignment4.id,
      },
    ],
  });

  const assignment5 = await prisma.assignment.create({
    data: {
      id: uuidv4(),
      title: 'Mengenal S3 Console',
      description: 'Membuat dan mengkonfigurasi bucket S3 melalui AWS console simulasi',
      type: 'AWS_SERVICE',
      points: 50,
      isPublished: true,
      classId: kelas1.id,
      moduleId: modul4.id,
    },
  });

  await prisma.assignmentValidator.createMany({
    data: [
      {
        id: uuidv4(),
        type: 'CONTAINS',
        targetPath: '/home/siswa/s3-bucket.txt',
        expectedValue: 'bucket-saya',
        hint1: 'Catat nama bucket yang kamu buat di file s3-bucket.txt',
        hint2: 'echo "bucket-saya" > ~/s3-bucket.txt',
        hint3: 'Simpan nama bucket ke dalam file teks',
        assignmentId: assignment5.id,
      },
      {
        id: uuidv4(),
        type: 'CONTAINS',
        targetPath: '/home/siswa/s3-bucket.txt',
        expectedValue: 'ap-southeast-1',
        hint1: 'Tulis juga region bucket yang kamu gunakan',
        hint2: 'Gunakan region Asia Tenggara (ap-southeast-1)',
        hint3: 'Tambahkan region di file s3-bucket.txt',
        assignmentId: assignment5.id,
      },
    ],
  });

  for (let i = 0; i < 3; i++) {
    const statuses: ('COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED')[] = [
      'COMPLETED',
      'IN_PROGRESS',
      'NOT_STARTED',
    ];
    const scores = [85, 45, undefined];
    await prisma.studentProgress.create({
      data: {
        userId: siswa[i].id,
        moduleId: modul1.id,
        status: statuses[i],
        score: scores[i],
        completedAt: statuses[i] === 'COMPLETED' ? new Date() : undefined,
      },
    });
  }

  for (let i = 0; i < 2; i++) {
    await prisma.studentProgress.create({
      data: {
        userId: siswa[i].id,
        moduleId: modul2.id,
        status: 'IN_PROGRESS',
        score: 30,
      },
    });
  }

  await prisma.achievement.create({
    data: {
      userId: siswa[0].id,
      badgeCode: 'cloud-beginner',
    },
  });

  await prisma.achievement.create({
    data: {
      userId: siswa[0].id,
      badgeCode: 'linux-newbie',
    },
  });

  await prisma.achievement.create({
    data: {
      userId: siswa[1].id,
      badgeCode: 'cloud-beginner',
    },
  });

  const notifications = [
    { userId: siswa[0].id, title: 'Selamat Datang', message: 'Selamat datang di SIMAWS-SMK! Mulai perjalanan belajar cloud computing kamu sekarang.' },
    { userId: siswa[0].id, title: 'Tugas Baru', message: 'Tugas "Navigasi Dasar" sudah tersedia. Kerjakan sekarang!' },
    { userId: siswa[0].id, title: 'Badge Baru!', message: 'Selamat! Kamu mendapatkan badge "Cloud Beginner" karena berhasil menyelesaikan modul pertama.' },
  ];

  for (const n of notifications) {
    await prisma.notification.create({
      data: {
        userId: n.userId,
        title: n.title,
        message: n.message,
      },
    });
  }

  console.log('✅ Seeding completed successfully!');
  console.log('   - 1 Superadmin, 2 Guru, 10 Siswa');
  console.log('   - 2 Kelas, 10 Class Members');
  console.log('   - 6 Modul, 5 Tugas dengan validators');
  console.log('   - Student Progress, Achievements, Notifications');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
