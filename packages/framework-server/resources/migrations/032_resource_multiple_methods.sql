-- One resource can hold several HTTP methods ("GET,PUT,DELETE"), so a route
-- that answers to several methods needs one row instead of one per method.
-- The column becomes a SET of the same values: every existing row (one
-- method, or ALL) stays as it is. ALL stands alone; the database refuses it
-- mixed with other methods, and refuses an empty set. Rows that Grant table
-- access creates keep one method each, because each action is its own
-- permission.

SET @is_set = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'admin_resources'
    AND COLUMN_NAME = 'http_method'
    AND DATA_TYPE = 'set'
);
SET @modify_sql = IF(
  @is_set = 0,
  'ALTER TABLE `admin_resources` MODIFY `http_method` SET(''GET'',''POST'',''PUT'',''DELETE'',''PATCH'',''ALL'') CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT ''ALL''',
  'SELECT 1'
);
PREPARE modify_statement FROM @modify_sql;
EXECUTE modify_statement;
DEALLOCATE PREPARE modify_statement;

-- An empty method (an invalid value the old ENUM let through) never matched
-- a request; NULL keeps that, and passes the check below.
UPDATE `admin_resources` SET `http_method` = NULL WHERE `http_method` = '';

SET @has_check = (
  SELECT COUNT(*)
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'admin_resources'
    AND CONSTRAINT_NAME = 'admin_resources_http_method_valid'
);
SET @check_sql = IF(
  @has_check = 0,
  'ALTER TABLE `admin_resources` ADD CONSTRAINT `admin_resources_http_method_valid` CHECK (`http_method` IS NULL OR (`http_method` <> '''' AND (`http_method` = ''ALL'' OR FIND_IN_SET(''ALL'', `http_method`) = 0)))',
  'SELECT 1'
);
PREPARE check_statement FROM @check_sql;
EXECUTE check_statement;
DEALLOCATE PREPARE check_statement;

START TRANSACTION;

UPDATE `tables_metadata`
SET `type` = 'multiSelect',
    `required` = 1,
    `config` = JSON_OBJECT('options', JSON_ARRAY(
      JSON_OBJECT('label', 'GET', 'value', 'GET'),
      JSON_OBJECT('label', 'POST', 'value', 'POST'),
      JSON_OBJECT('label', 'PUT', 'value', 'PUT'),
      JSON_OBJECT('label', 'DELETE', 'value', 'DELETE'),
      JSON_OBJECT('label', 'PATCH', 'value', 'PATCH'),
      JSON_OBJECT('label', 'ALL (every method)', 'value', 'ALL', 'exclusive', TRUE)
    )),
    `updatedAt` = CURRENT_TIMESTAMP
WHERE `table_name` = 'admin_resources' AND `column_name` = 'http_method';

COMMIT;
