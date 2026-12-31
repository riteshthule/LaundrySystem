"""Run against a fresh in-memory database. No shop data is opened."""
import json
import re
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
T = "2026-12-26T08:30:00.000Z"

class BaselineTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript((ROOT / "db/V001__baseline.sql").read_text(encoding="utf-8-sig"))
        self.db.execute("PRAGMA foreign_keys=ON")
    def tearDown(self):
        self.db.close()
    def seed(self):
        d = self.db
        d.execute("INSERT INTO customers(id,customer_code,name,created_at,updated_at) VALUES(1,'C1','Test',?,?)",(T,T))
        d.execute("INSERT INTO services(id,code,name,default_unit,pricing_mode,created_at,updated_at) VALUES(1,'WASH','Wash','KG','FIXED',?,?)",(T,T))
        d.execute("INSERT INTO service_rates(id,service_id,rate_paise,effective_from,created_at) VALUES(1,1,7000,?,?)",(T,T))
        d.execute("INSERT INTO workflow_templates(id,service_id,version,active,created_at) VALUES(1,1,1,1,?)",(T,))
        d.execute("INSERT INTO workflow_steps(template_id,sequence_no,task_type,required) VALUES(1,1,'WASHING',1)")
        for n in (1,2):
            d.execute("INSERT INTO orders(id,order_number,customer_id,created_at,due_at,fulfillment_type,request_key,request_hash) VALUES(?,?,1,?,?,'SHOP',?,?)",
                      (n,"O"+str(n),T,T,"key"+str(n),"hash"+str(n)))
            d.execute("INSERT INTO order_items(id,order_id,service_id,service_rate_id,workflow_template_id,description_snapshot,unit_snapshot,quantity_scaled,quantity_scale,rate_paise,line_total_paise) VALUES(?,?,1,1,1,'Clothes','KG',25,1,7000,17500)",(n,n))
            d.execute("INSERT INTO packages(id,order_id,package_label) VALUES(?,?,?)",(n,n,"Bag"))
        d.commit()
    def test_seed_and_integrity(self):
        self.assertEqual(self.db.execute("SELECT count(*) FROM storage_locations WHERE kind='FIXED'").fetchone()[0],24)
        self.assertEqual(self.db.execute("PRAGMA integrity_check").fetchone()[0],"ok")
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])
    def test_fixed_slot_exclusive_and_move(self):
        self.seed()
        d=self.db
        d.execute("INSERT INTO storage_assignments(id,package_id,location_id,assigned_at) VALUES(1,1,1,?)",(T,))
        with self.assertRaises(sqlite3.IntegrityError):
            d.execute("INSERT INTO storage_assignments(package_id,location_id,assigned_at) VALUES(2,1,?)",(T,))
        d.execute("UPDATE storage_assignments SET released_at=? WHERE id=1",(T,))
        d.execute("INSERT INTO storage_assignments(package_id,location_id,assigned_at,previous_assignment_id) VALUES(1,2,?,1)",(T,))
        self.assertEqual(d.execute("SELECT count(*) FROM storage_assignments").fetchone()[0],2)
    def test_cross_order_allocation_rejected(self):
        self.seed()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO package_items(package_id,order_item_id,order_id,quantity_scaled) VALUES(1,2,1,1)")
    def test_required_task_cannot_skip(self):
        self.seed()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO order_tasks(order_item_id,sequence_no,task_type,required,status) VALUES(1,1,'WASHING',1,'SKIPPED')")
    def test_duplicate_request_key(self):
        self.seed()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE orders SET request_key='key1' WHERE id=2")
    def test_transaction_rollback(self):
        self.seed()
        with self.assertRaises(sqlite3.IntegrityError):
            with self.db:
                self.db.execute("UPDATE orders SET notes='temporary' WHERE id=1")
                self.db.execute("UPDATE orders SET request_key='key1' WHERE id=2")
        self.assertIsNone(self.db.execute("SELECT notes FROM orders WHERE id=1").fetchone()[0])

class ContractTests(unittest.TestCase):
    def test_references_and_operations(self):
        spec=json.loads((ROOT/"openapi.json").read_text(encoding="utf-8"))
        self.assertEqual(spec["openapi"],"3.1.0")
        ids=set()
        for path,methods in spec["paths"].items():
            for method,op in methods.items():
                self.assertNotIn(op["operationId"],ids)
                ids.add(op["operationId"])
                if "{id}" in path:
                    self.assertTrue(any(p["name"]=="id" and p["in"]=="path" and p["required"] for p in op["parameters"]))
        def check(v):
            if isinstance(v,dict):
                if "$ref" in v:
                    self.assertTrue(v["$ref"].startswith("#/"))
                    target=spec
                    for part in v["$ref"][2:].split("/"): target=target[part]
                for x in v.values(): check(x)
            elif isinstance(v,list):
                for x in v: check(x)
        check(spec)
    def test_quantity_pattern(self):
        spec=json.loads((ROOT/"openapi.json").read_text(encoding="utf-8"))
        q=spec["components"]["schemas"]["ItemDraft"]["properties"]["quantity"]["pattern"]
        for v in ["2.5","4","0.125"]: self.assertIsNotNone(re.fullmatch(q,v))
        for v in ["-1","1.0001","1e3"]: self.assertIsNone(re.fullmatch(q,v))

if __name__ == "__main__":
    unittest.main()

