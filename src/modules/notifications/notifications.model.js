/* ==========================================
   notification.model.js
========================================== */

import db from "#config/database.js";

const NotificationModel = {

    getNotifications: async (user_id) => {
        const [rows] = await db.query(`
            SELECT
                notification_id,
                sender_id,
                title,
                message,
                notification_type,
                module_name,
                reference_id,
                is_read,
                is_seen,
                is_push_sent,
                created_date,
                read_date,
                meta_data
            FROM ab_task_notifications
            WHERE user_id = ?
            ORDER BY notification_id DESC
            LIMIT 20
        `, [user_id]);

        return rows;
    },

    getUnreadCount: async (user_id) => {
        const [rows] = await db.query(`
            SELECT COUNT(*) AS total
            FROM ab_task_notifications
            WHERE user_id = ?
            AND is_read = 0
        `, [user_id]);

        return rows[0].total;
    },

    markAsRead: async (
        notification_id,
        user_id
    ) => {
        await db.query(`
            UPDATE ab_task_notifications
            SET
                is_read = 1,
                read_date = NOW()
            WHERE notification_id = ?
            AND user_id = ?
        `, [notification_id, user_id]);
    },

    markAllAsRead: async (user_id) => {
        await db.query(`
            UPDATE ab_task_notifications
            SET
                is_read = 1,
                read_date = NOW()
            WHERE user_id = ?
            AND is_read = 0
        `, [user_id]);
    }

};

export default NotificationModel;
