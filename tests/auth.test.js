const { resetDatabase, createUser, login, newApp, request, query, pool, PASSWORD } = require('./helpers');

const app = newApp();

beforeAll(resetDatabase);
afterAll(() => pool.end());

describe('POST /api/auth/register', () => {
  test('mendaftarkan pengunjung baru dan tidak mengembalikan kata sandi', async () => {
    const res = await request(app).post('/api/auth/register').send({
      nama_lengkap: 'Budi Santoso',
      email: 'Budi@Example.com',
      nomor_telepon: '0812-3456-7890',
      kata_sandi: 'Rahasia123',
      role: 'admin', // harus diabaikan
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ success: true, data: { email: 'budi@example.com', role: 'pengunjung' } });
    expect(JSON.stringify(res.body)).not.toMatch(/kata_sandi|Rahasia123/);
    const [row] = await query("SELECT role, nomor_telepon, kata_sandi FROM users WHERE email = 'budi@example.com'");
    expect(row.role).toBe('pengunjung');
    expect(row.nomor_telepon).toBe('081234567890');
    expect(row.kata_sandi).toMatch(/^\$2[aby]\$/);
  });

  test('menolak email yang sudah terdaftar dengan 409', async () => {
    const res = await request(app).post('/api/auth/register').send({
      nama_lengkap: 'Budi Lagi',
      email: 'budi@example.com',
      nomor_telepon: '081234567891',
      kata_sandi: 'Rahasia123',
    });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ success: false, error: { code: 'CONFLICT' } });
  });

  test('validasi input mengembalikan 400 dengan detail per field', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'x@gnail.com', kata_sandi: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.error.fields)).toEqual(
      expect.arrayContaining(['nama_lengkap', 'email', 'nomor_telepon', 'kata_sandi']),
    );
  });
});

describe('POST /api/auth/login', () => {
  beforeAll(async () => {
    await createUser({ email: 'sari@example.com', telepon: '085700001111' });
    await createUser({ email: 'nonaktif@example.com', status: 'Nonaktif' });
  });

  test('login dengan email (field lama `email`) mengembalikan token & role', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'SARI@example.com', kata_sandi: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ token_type: 'Bearer', user: { email: 'sari@example.com', role: 'pengunjung' } });
    expect(typeof res.body.data.token).toBe('string');
    expect(res.body.data.expires_in).toBe(3600);
  });

  test('login dengan nomor telepon', async () => {
    const res = await request(app).post('/api/auth/login').send({ identifier: '0857-0000-1111', kata_sandi: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('sari@example.com');
  });

  test('pesan gagal seragam untuk email tak dikenal & kata sandi salah', async () => {
    const unknown = await request(app).post('/api/auth/login').send({ email: 'tidakada@example.com', kata_sandi: PASSWORD });
    const wrong = await request(app).post('/api/auth/login').send({ email: 'sari@example.com', kata_sandi: 'salah123' });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.message).toBe(wrong.body.message);
  });

  test('akun nonaktif ditolak 403', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'nonaktif@example.com', kata_sandi: PASSWORD });
    expect(res.status).toBe(403);
  });
});

describe('GET /api/auth/me & profil', () => {
  test('tanpa token -> 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test('token palsu -> 401', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
  });

  test('akun yang dinonaktifkan setelah login langsung ditolak', async () => {
    const id = await createUser({ email: 'akan-nonaktif@example.com' });
    const token = await login(app, 'akan-nonaktif@example.com');
    await query("UPDATE users SET status_akun = 'Nonaktif' WHERE id = ?", [id]);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('ubah profil & kata sandi', async () => {
    const token = await login(app, 'sari@example.com');
    const auth = { Authorization: `Bearer ${token}` };

    const update = await request(app)
      .put('/api/users/me')
      .set(auth)
      .send({ nama_lengkap: 'Sari Wulandari', domisili: 'Malang', tanggal_lahir: '2001-05-17', role: 'admin' });
    expect(update.status).toBe(200);
    expect(update.body.data).toMatchObject({ nama_lengkap: 'Sari Wulandari', domisili: 'Malang', tanggal_lahir: '2001-05-17', role: 'pengunjung' });

    const wrongOld = await request(app).put('/api/users/me/kata-sandi').set(auth).send({ kata_sandi_lama: 'salah', kata_sandi_baru: 'BaruSekali9' });
    expect(wrongOld.status).toBe(400);

    const change = await request(app).put('/api/users/me/kata-sandi').set(auth).send({ kata_sandi_lama: PASSWORD, kata_sandi_baru: 'BaruSekali9' });
    expect(change.status).toBe(200);
    await expect(login(app, 'sari@example.com', 'BaruSekali9')).resolves.toEqual(expect.any(String));
  });
});
