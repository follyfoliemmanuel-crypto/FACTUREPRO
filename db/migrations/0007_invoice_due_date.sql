-- Add due date for invoices/documents (optional)
ALTER TABLE fp.documents ADD COLUMN IF NOT EXISTS due_date date;
