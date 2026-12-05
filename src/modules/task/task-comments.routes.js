import express from 'express';
import * as taskCommentsController from './task-comments.controller.js';
const commentsRoutes = express.Router();
commentsRoutes.post('/comments', taskCommentsController.list);
commentsRoutes.put('/comments/create', taskCommentsController.getTaskCommentDetails);
commentsRoutes.post('/comments/delete', taskCommentsController.deleteTaskComment);
commentsRoutes.get('/comments/:id', taskCommentsController.getTaskCommentDetails);
commentsRoutes.post('/comments/:id', taskCommentsController.getTaskCommentDetails);


export default commentsRoutes;
