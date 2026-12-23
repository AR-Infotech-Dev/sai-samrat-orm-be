CREATE TABLE ab_tasks (
    task_id INT AUTO_INCREMENT PRIMARY KEY,
    task_no VARCHAR(45),
    query_type INT,
    reason VARCHAR(250),
    description TEXT,
    assignee INT,
    start_date DATE,
    due_date DATE,
    task_status INT,
    task_priority INT,
    status ENUM('active', 'inactive') DEFAULT 'active',
    company_id INT,
    created_by INT,
    created_date DATETIME,
    modified_by INT,
    modified_date DATETIME
);

CREATE TABLE ab_tasks_comments (
    comment_id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT,
    record_type ENUM('task', 'ticket'),
    user_id INT,
    comment_text TEXT,
    created_date DATETIME,
    modified_by INT,
    modified_date DATETIME,
    status ENUM('active', 'inactive', 'delete')
);

CREATE TABLE ab_tasks_history (
    history_id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT,
    action_type VARCHAR(50),
    field_name VARCHAR(50),
    old_value TEXT,
    new_value TEXT,
    changed_by INT,
    created_date DATETIME,
    comment VARCHAR(250)
);

CREATE TABLE ab_tasks_work_logs (
    work_log_id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT,
    employee_id INT,
    company_id INT,
    work_start_at DATETIME,
    work_end_at DATETIME,
    spent_minutes INT,
    work_details TEXT,
    work_status VARCHAR(50),
    created_by INT,
    created_date DATETIME,
    modified_by INT,
    modified_date DATETIME,
    status VARCHAR(20)
);

-- ******************************************************************************

24/11/2026

DROP TABLE IF EXISTS ab_tasks_work_logs;

ALTER TABLE ab_tasks
DROP COLUMN query_type;

ALTER TABLE ab_tasks
ADD COLUMN title VARCHAR(255) NOT NULL AFTER task_no;

-- **********************************************************************************

25/11/2026

CREATE TABLE `ab_notifications` (
    `notification_id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT DEFAULT NULL,
    `sender_id` BIGINT DEFAULT NULL,
    `title` VARCHAR(255) DEFAULT NULL,
    `message` TEXT,
    `notification_type` VARCHAR(50) DEFAULT NULL,
    `module_name` VARCHAR(50) DEFAULT NULL,
    `reference_id` BIGINT DEFAULT NULL,
    `is_read` ENUM('y', 'n') DEFAULT 'n',
    `is_seen` ENUM('y', 'n') DEFAULT 'n',
    `is_push_sent` ENUM('y', 'n') DEFAULT 'n',
    `created_date` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `read_date` DATETIME DEFAULT NULL,
    `meta_data` JSON DEFAULT NULL,

    PRIMARY KEY (`notification_id`),

    KEY `idx_notifications_user_id` (`user_id`),
    KEY `idx_notifications_sender_id` (`sender_id`),
    KEY `idx_notifications_module_reference` (`module_name`, `reference_id`),
    KEY `idx_notifications_user_read` (`user_id`, `is_read`)
);

-- *************************************************************************************

27/11/2026

CREATE TABLE `ab_task_attachments` (
    `attachment_id` BIGINT NOT NULL AUTO_INCREMENT,
    `task_id` BIGINT NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `file_path` VARCHAR(500) NOT NULL,
    `file_size` BIGINT DEFAULT NULL,
    `mime_type` VARCHAR(100) DEFAULT NULL,
    `status` ENUM('active', 'inactive') DEFAULT 'active',
    `created_by` BIGINT DEFAULT NULL,
    `created_date` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `modified_by` BIGINT DEFAULT NULL,
    `modified_date` DATETIME DEFAULT NULL,
    PRIMARY KEY (`attachment_id`),
    KEY `idx_task_attachments_task_id` (`task_id`)
);

-- *********************************************************************************

4/12/2026

ALTER TABLE ab_notifications
RENAME TO ab_task_notifications;

-- ************************************************************************************

8/12/2026

ALTER TABLE ab_tasks_history
ADD COLUMN attachment_id BIGINT NULL AFTER task_id;


-- ************************************************************************************

14/12/2026

CREATE TABLE ab_task_email_logs (
    email_log_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    task_id BIGINT NOT NULL,
    recipient_email VARCHAR(255) NOT NULL,
    email_type ENUM('due_date_reminder', 'overdue') NOT NULL,
    due_date DATE NULL,
    sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    status ENUM('sent', 'failed') DEFAULT 'sent'
);


***********************************************************************************************************