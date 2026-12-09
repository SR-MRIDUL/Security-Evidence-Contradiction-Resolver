import os
import unittest
from datetime import datetime, timezone

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-only-secret-not-for-production")

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.database import Base
from app.models.user import User
from app.models.investigation import Investigation
from app.models.uploaded_file import UploadedFile
from app.models.evidence_permission import EvidencePermission
from app.core.evidence_access import can_view_evidence, can_view_investigation


class EvidencePermissionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.db = self.Session()

        self.owner = User(full_name="Owner", email="owner@example.test", hashed_password="x", role="user")
        self.admin = User(full_name="Admin", email="admin@example.test", hashed_password="x", role="admin")
        self.analyst = User(full_name="Analyst", email="analyst@example.test", hashed_password="x", role="analyst")
        self.other_user = User(full_name="Other", email="other@example.test", hashed_password="x", role="user")
        self.db.add_all([self.owner, self.admin, self.analyst, self.other_user])
        self.db.commit()

        self.investigation = Investigation(title="Private investigation", created_by=self.owner.id)
        self.db.add(self.investigation)
        self.db.commit()
        self.file = UploadedFile(
            original_filename="private.log",
            stored_filename="private.log",
            file_path="/tmp/private.log",
            file_type="log",
            file_size=10,
            uploaded_by=self.owner.id,
            investigation_id=self.investigation.id,
        )
        self.db.add(self.file)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_private_by_default_denies_admin_and_analyst(self):
        self.assertTrue(can_view_evidence(self.db, self.owner, self.file))
        self.assertFalse(can_view_evidence(self.db, self.admin, self.file))
        self.assertFalse(can_view_evidence(self.db, self.analyst, self.file))
        self.assertFalse(can_view_evidence(self.db, self.other_user, self.file))

    def test_owner_can_grant_only_selected_role(self):
        self.db.add(EvidencePermission(evidence_id=self.file.id, owner_id=self.owner.id, granted_role="admin"))
        self.db.commit()
        self.assertTrue(can_view_evidence(self.db, self.admin, self.file))
        self.assertFalse(can_view_evidence(self.db, self.analyst, self.file))

    def test_revoked_permission_denies_access(self):
        self.db.add(EvidencePermission(
            evidence_id=self.file.id,
            owner_id=self.owner.id,
            granted_role="analyst",
            revoked_at=datetime.now(timezone.utc),
        ))
        self.db.commit()
        self.assertFalse(can_view_evidence(self.db, self.analyst, self.file))

    def test_shared_investigation_is_readable_but_not_shared_to_other_role(self):
        self.db.add(EvidencePermission(evidence_id=self.file.id, owner_id=self.owner.id, granted_role="admin"))
        self.db.commit()
        self.assertTrue(can_view_investigation(self.db, self.admin, self.investigation))
        self.assertFalse(can_view_investigation(self.db, self.analyst, self.investigation))


if __name__ == "__main__":
    unittest.main()
