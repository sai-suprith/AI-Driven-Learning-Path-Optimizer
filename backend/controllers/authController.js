import { query } from '../config/db.js';
import { hashPassword, verifyPassword, signToken } from '../middleware/authMiddleware.js';
import { createNotification } from './notificationController.js';

export const register = async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const hashed = hashPassword(password);
    const userResult = await query(
      'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email, role',
      [name.trim(), normalizedEmail, hashed]
    );

    const user = userResult.rows[0];
    const token = signToken({ id: user.id, email: user.email, role: user.role });

    await createNotification(
      user.id,
      'system',
      `Welcome ${user.name}! Take a quick domain quiz or mock interview to calibrate your AI Learning Path.`
    );

    res.status(201).json({
      message: 'User registered successfully',
      user,
      token,
    });
  } catch (error) {
    console.error('Registration error:', error);
    if (error.code === '23505' || String(error.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: 'Server error during registration' });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const userResult = await query(
      'SELECT id, name, email, password, role FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = userResult.rows[0];

    if (!verifyPassword(password, user.password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Upgrade legacy plaintext password to scrypt hash transparently
    if (!user.password.startsWith('scrypt$')) {
      await query('UPDATE users SET password = $1 WHERE id = $2', [hashPassword(password), user.id]);
    }

    delete user.password;
    const token = signToken({ id: user.id, email: user.email, role: user.role });

    res.status(200).json({
      message: 'Login successful',
      user,
      token,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login' });
  }
};

export const getCurrentUser = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    const result = await query('SELECT id, name, email, role, created_at FROM users WHERE id = $1', [userId]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.status(200).json({ user: result.rows[0] });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const updateProfile = async (req, res) => {
  const userId = req.body.userId || req.user?.id;
  const { name } = req.body;

  if (!userId || !name) {
    return res.status(400).json({ error: 'User ID and name are required' });
  }

  try {
    const result = await query(
      'UPDATE users SET name = $1 WHERE id = $2 RETURNING id, name, email, role',
      [name.trim(), userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.status(200).json({
      message: 'Profile updated successfully',
      user: result.rows[0],
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Server error during profile update' });
  }
};

export const changePassword = async (req, res) => {
  const userId = req.body.userId || req.user?.id;
  const { currentPassword, newPassword } = req.body;

  if (!userId || !currentPassword || !newPassword) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }

  try {
    const userResult = await query('SELECT password FROM users WHERE id = $1', [userId]);

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!verifyPassword(currentPassword, userResult.rows[0].password)) {
      return res.status(401).json({ error: 'Incorrect current password' });
    }

    await query('UPDATE users SET password = $1 WHERE id = $2', [hashPassword(newPassword), userId]);

    res.status(200).json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Server error during password change' });
  }
};
