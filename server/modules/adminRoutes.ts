import { Router } from 'express';
import { adminController } from '../controllers/adminController.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/overview', adminController.overview);
adminRouter.post('/complaints/:id/moderate', adminController.moderateComplaint);
adminRouter.post('/users', adminController.createUser);
adminRouter.patch('/users/:id', adminController.updateUser);
adminRouter.patch('/settings', adminController.updateSettings);
