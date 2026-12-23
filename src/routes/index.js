import express from 'express';

import systemRoutes from '#modules/system/system.routes.js';
import loginRoutes from '#modules/auth/auth.routes.js';
import usersRoutes from '#modules/users/users.routes.js';
import menuRoutes from '#modules/menus/menus.routes.js';
import customerRoutes from '#modules/customer/customer.routes.js';
import categoryRoutes from '#modules/categories/categories.routes.js';
import productRoutes from '#modules/product/product.routes.js';
import moduleAccessRoutes from '#modules/module-access/module-access.routes.js';
import dashboardRoutes from '#modules/dashboard/dashboard.routes.js';
import bootstrapRoutes from '#modules/bootstrap/bootstrap.routes.js';
import ordersRoutes from '#modules/orders/orders.routes.js';
import { verifyToken } from '#middlewares/auth.middleware.js';

import departmentRoutes from '#modules/departments/departments.routes.js';

import machinesRoutes from '#modules/machines/machines.routes.js';

import shiftRoutes from '#modules/shifts/shifts.routes.js';

import manufacturingPartsRoutes from '#modules/parts/parts.routes.js';

import materialRoutes from '#modules/materials/materials.routes.js';

import parametersRoutes from '#modules/parameters/parameters.routes.js';

import vendorRoutes from '#modules/vendors/vendors.routes.js';

import castingProductionRoutes from '#modules/casting-productions/casting-productions.routes.js';

import inspectionRoutes from '#modules/inspection/inspection.routes.js';
import taskRoutes from '#modules/task/task.routes.js';
import commentsRoutes from '#modules/task/task-comments.routes.js';

import notiicationRoutes from '#modules/notifications/notifications.routes.js';

const router = express.Router();
router.use('/inspection', verifyToken, inspectionRoutes);

router.use('/', loginRoutes);
router.use('/', bootstrapRoutes);
router.use('/system', verifyToken, systemRoutes);
router.use('/dashboard', verifyToken, dashboardRoutes);
router.use('/users', verifyToken, usersRoutes);
router.use('/menus', verifyToken, menuRoutes);
router.use('/categories', verifyToken, categoryRoutes);
router.use('/customers', verifyToken, customerRoutes);
router.use('/products', verifyToken, productRoutes);
router.use('/permissions', verifyToken, moduleAccessRoutes);
router.use('/orders', verifyToken, ordersRoutes);
router.use('/production-notes', verifyToken, ordersRoutes);

router.use('/departments', verifyToken, departmentRoutes);
router.use('/machines', verifyToken, machinesRoutes);
router.use('/shifts', verifyToken, shiftRoutes);
router.use('/parts', verifyToken, manufacturingPartsRoutes);
router.use('/materials', verifyToken, materialRoutes);
router.use('/parameters', verifyToken, parametersRoutes);
router.use('/vendors', verifyToken, vendorRoutes);
router.use('/casting-productions', verifyToken, castingProductionRoutes);
router.use('/tasks', verifyToken, taskRoutes);
router.use('/', verifyToken, commentsRoutes);
router.use('/notifications', verifyToken, notiicationRoutes);

export default router;
