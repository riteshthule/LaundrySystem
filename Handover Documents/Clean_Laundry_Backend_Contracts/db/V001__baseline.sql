-- Clean Laundry v1 proposed SQLite baseline. See the design sections of this PDF.
-- Apply once to a new database through a versioned migration runner.
PRAGMA foreign_keys = ON;

CREATE TABLE customers (
 id INTEGER PRIMARY KEY, customer_code TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL CHECK(length(trim(name)) > 0), mobile TEXT, address TEXT, notes TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE services (
 id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 name_mr TEXT, default_unit TEXT NOT NULL CHECK(default_unit IN ('KG','PIECE','PAIR','SET','CUSTOM')),
 pricing_mode TEXT NOT NULL CHECK(pricing_mode IN ('FIXED','STARTING','MANUAL')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), notes TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE service_rates (
 id INTEGER PRIMARY KEY, service_id INTEGER NOT NULL REFERENCES services(id),
 rate_paise INTEGER NOT NULL CHECK(rate_paise >= 0), effective_from TEXT NOT NULL,
 effective_to TEXT, notes TEXT, created_at TEXT NOT NULL,
 UNIQUE(service_id,effective_from), UNIQUE(id,service_id),
 CHECK(effective_to IS NULL OR effective_to > effective_from)
);
CREATE TABLE workflow_templates (
 id INTEGER PRIMARY KEY, service_id INTEGER NOT NULL REFERENCES services(id),
 version INTEGER NOT NULL CHECK(version > 0), active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
 created_at TEXT NOT NULL, UNIQUE(service_id,version), UNIQUE(id,service_id)
);
CREATE UNIQUE INDEX one_active_workflow ON workflow_templates(service_id) WHERE active=1;
CREATE TABLE workflow_steps (
 id INTEGER PRIMARY KEY, template_id INTEGER NOT NULL REFERENCES workflow_templates(id),
 sequence_no INTEGER NOT NULL CHECK(sequence_no > 0), task_type TEXT NOT NULL,
 required INTEGER NOT NULL CHECK(required IN (0,1)), duration_minutes INTEGER CHECK(duration_minutes >= 0),
 UNIQUE(template_id,sequence_no)
);
CREATE TABLE number_sequences (
 name TEXT NOT NULL, period_key TEXT NOT NULL, next_value INTEGER NOT NULL CHECK(next_value > 0),
 PRIMARY KEY(name,period_key)
);
CREATE TABLE orders (
 id INTEGER PRIMARY KEY, order_number TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers(id),
 created_at TEXT NOT NULL, due_at TEXT NOT NULL, fulfillment_type TEXT NOT NULL
 CHECK(fulfillment_type IN ('SHOP','PICKUP','DELIVERY','BOTH')), notes TEXT,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
 request_key TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL
);
CREATE TABLE order_items (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
 service_id INTEGER NOT NULL REFERENCES services(id), service_rate_id INTEGER,
 workflow_template_id INTEGER NOT NULL, description_snapshot TEXT NOT NULL,
 unit_snapshot TEXT NOT NULL CHECK(unit_snapshot IN ('KG','PIECE','PAIR','SET','CUSTOM')),
 quantity_scaled INTEGER NOT NULL CHECK(quantity_scaled > 0), quantity_scale INTEGER NOT NULL CHECK(quantity_scale BETWEEN 0 AND 3),
 rate_paise INTEGER NOT NULL CHECK(rate_paise >= 0), line_total_paise INTEGER NOT NULL CHECK(line_total_paise >= 0),
 instructions TEXT, UNIQUE(id,order_id),
 FOREIGN KEY(service_rate_id,service_id) REFERENCES service_rates(id,service_id),
 FOREIGN KEY(workflow_template_id,service_id) REFERENCES workflow_templates(id,service_id)
);
CREATE TABLE order_tasks (
 id INTEGER PRIMARY KEY, order_item_id INTEGER NOT NULL REFERENCES order_items(id),
 sequence_no INTEGER NOT NULL CHECK(sequence_no > 0), task_type TEXT NOT NULL,
 required INTEGER NOT NULL CHECK(required IN (0,1)), duration_minutes INTEGER CHECK(duration_minutes >= 0),
 status TEXT NOT NULL CHECK(status IN ('PENDING','IN_PROGRESS','COMPLETED','SKIPPED')),
 planned_start TEXT, due_at TEXT, started_at TEXT, completed_at TEXT, notes TEXT,
 UNIQUE(order_item_id,sequence_no), CHECK(status <> 'SKIPPED' OR required=0),
 CHECK(status <> 'COMPLETED' OR completed_at IS NOT NULL)
);
CREATE TABLE packages (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), package_label TEXT NOT NULL,
 handed_over_at TEXT, UNIQUE(order_id,package_label), UNIQUE(id,order_id)
);
CREATE TABLE package_items (
 package_id INTEGER NOT NULL, order_item_id INTEGER NOT NULL, order_id INTEGER NOT NULL,
 quantity_scaled INTEGER NOT NULL CHECK(quantity_scaled > 0),
 PRIMARY KEY(package_id,order_item_id),
 FOREIGN KEY(package_id,order_id) REFERENCES packages(id,order_id),
 FOREIGN KEY(order_item_id,order_id) REFERENCES order_items(id,order_id)
);
CREATE TABLE storage_locations (
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('FIXED','CUSTOM')),
 code TEXT UNIQUE, description TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 CHECK((kind='FIXED' AND code IS NOT NULL) OR (kind='CUSTOM' AND code IS NULL))
);
CREATE TABLE storage_assignments (
 id INTEGER PRIMARY KEY, package_id INTEGER NOT NULL REFERENCES packages(id),
 location_id INTEGER NOT NULL REFERENCES storage_locations(id), assigned_at TEXT NOT NULL,
 released_at TEXT, previous_assignment_id INTEGER REFERENCES storage_assignments(id),
 CHECK(released_at IS NULL OR released_at >= assigned_at)
);
CREATE UNIQUE INDEX active_package_location ON storage_assignments(package_id,location_id) WHERE released_at IS NULL;
CREATE TRIGGER fixed_slot_insert BEFORE INSERT ON storage_assignments
WHEN NEW.released_at IS NULL AND (SELECT kind FROM storage_locations WHERE id=NEW.location_id)='FIXED'
 AND EXISTS(SELECT 1 FROM storage_assignments WHERE location_id=NEW.location_id AND released_at IS NULL)
BEGIN SELECT RAISE(ABORT,'fixed slot occupied'); END;
CREATE TRIGGER fixed_slot_update BEFORE UPDATE ON storage_assignments
WHEN NEW.released_at IS NULL AND (SELECT kind FROM storage_locations WHERE id=NEW.location_id)='FIXED'
 AND EXISTS(SELECT 1 FROM storage_assignments WHERE location_id=NEW.location_id AND released_at IS NULL AND id<>OLD.id)
BEGIN SELECT RAISE(ABORT,'fixed slot occupied'); END;
CREATE TABLE bills (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id), bill_number TEXT NOT NULL UNIQUE,
 issued_at TEXT NOT NULL, business_name TEXT NOT NULL, business_address TEXT, business_phone TEXT,
 business_tax_details TEXT, footer TEXT, customer_code TEXT NOT NULL, customer_name TEXT NOT NULL,
 customer_mobile TEXT, customer_address TEXT, currency TEXT NOT NULL CHECK(currency='INR'),
 subtotal_paise INTEGER NOT NULL CHECK(subtotal_paise >= 0), adjustment_paise INTEGER NOT NULL DEFAULT 0,
 total_paise INTEGER NOT NULL CHECK(total_paise >= 0), snapshot_version INTEGER NOT NULL DEFAULT 1,
 CHECK(total_paise=subtotal_paise+adjustment_paise), UNIQUE(id,order_id)
);
CREATE TABLE bill_lines (
 id INTEGER PRIMARY KEY, bill_id INTEGER NOT NULL, order_id INTEGER NOT NULL, order_item_id INTEGER NOT NULL UNIQUE,
 line_no INTEGER NOT NULL CHECK(line_no > 0), description TEXT NOT NULL, unit TEXT NOT NULL,
 quantity_scaled INTEGER NOT NULL CHECK(quantity_scaled > 0), quantity_scale INTEGER NOT NULL CHECK(quantity_scale BETWEEN 0 AND 3),
 rate_paise INTEGER NOT NULL CHECK(rate_paise >= 0), line_total_paise INTEGER NOT NULL CHECK(line_total_paise >= 0),
 UNIQUE(bill_id,line_no), FOREIGN KEY(bill_id,order_id) REFERENCES bills(id,order_id),
 FOREIGN KEY(order_item_id,order_id) REFERENCES order_items(id,order_id)
);
CREATE TABLE bill_adjustments (
 id INTEGER PRIMARY KEY, bill_id INTEGER NOT NULL REFERENCES bills(id),
 kind TEXT NOT NULL CHECK(kind IN ('DISCOUNT','PICKUP_CHARGE','DELIVERY_CHARGE','TAX','OTHER')),
 amount_paise INTEGER NOT NULL, description TEXT NOT NULL
);
CREATE TABLE payments (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
 amount_paise INTEGER NOT NULL CHECK(amount_paise <> 0), method TEXT NOT NULL CHECK(method IN ('CASH','UPI')),
 received_at TEXT NOT NULL, recorded_at TEXT NOT NULL, reference TEXT, note TEXT,
 correction_of INTEGER, request_key TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
 UNIQUE(id,order_id), FOREIGN KEY(correction_of,order_id) REFERENCES payments(id,order_id),
 CHECK((correction_of IS NULL AND amount_paise > 0) OR (correction_of IS NOT NULL AND amount_paise < 0))
);
CREATE UNIQUE INDEX one_payment_reversal ON payments(correction_of) WHERE correction_of IS NOT NULL;
CREATE TABLE fulfillment_jobs (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), kind TEXT NOT NULL CHECK(kind IN ('PICKUP','DELIVERY')),
 address_snapshot TEXT, contact_snapshot TEXT, planned_at TEXT, completed_at TEXT,
 status TEXT NOT NULL CHECK(status IN ('PENDING','IN_PROGRESS','COMPLETED','CANCELLED')),
 notes TEXT, UNIQUE(order_id,kind), CHECK(status <> 'COMPLETED' OR completed_at IS NOT NULL)
);
CREATE TABLE history_events (
 id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders(id), entity_type TEXT NOT NULL, entity_id INTEGER,
 event_type TEXT NOT NULL, occurred_at TEXT NOT NULL, details_json TEXT NOT NULL
);
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE backup_runs (
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('BACKUP','RESTORE')),
 started_at TEXT NOT NULL, finished_at TEXT, destination TEXT NOT NULL,
 result TEXT NOT NULL CHECK(result IN ('RUNNING','SUCCESS','FAILED')), message TEXT
);
CREATE INDEX customer_name ON customers(name);
CREATE INDEX customer_mobile ON customers(mobile);
CREATE INDEX rate_lookup ON service_rates(service_id,effective_from,effective_to);
CREATE INDEX order_customer ON orders(customer_id,created_at);
CREATE INDEX order_due ON orders(due_at);
CREATE INDEX item_order ON order_items(order_id);
CREATE INDEX task_queue ON order_tasks(task_type,status,due_at);
CREATE INDEX storage_location_history ON storage_assignments(location_id,released_at);
CREATE INDEX storage_package_history ON storage_assignments(package_id,assigned_at);
CREATE INDEX payment_order ON payments(order_id,received_at);
CREATE INDEX payment_date ON payments(received_at);
CREATE INDEX bill_date ON bills(issued_at);
CREATE INDEX history_order ON history_events(order_id,occurred_at);
CREATE INDEX fulfillment_queue ON fulfillment_jobs(kind,status,planned_at);
INSERT INTO storage_locations(kind,code,description) VALUES
 ('FIXED','A1','A1'),('FIXED','A2','A2'),('FIXED','A3','A3'),('FIXED','A4','A4'),
 ('FIXED','B1','B1'),('FIXED','B2','B2'),('FIXED','B3','B3'),('FIXED','B4','B4'),
 ('FIXED','C1','C1'),('FIXED','C2','C2'),('FIXED','C3','C3'),('FIXED','C4','C4'),
 ('FIXED','D1','D1'),('FIXED','D2','D2'),('FIXED','D3','D3'),('FIXED','D4','D4'),
 ('FIXED','E1','E1'),('FIXED','E2','E2'),('FIXED','E3','E3'),('FIXED','E4','E4'),
 ('FIXED','F1','F1'),('FIXED','F2','F2'),('FIXED','F3','F3'),('FIXED','F4','F4');

