import uuid
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models
from django.db.models import Q
from django.db.models.functions import Now

class AppUserManager(BaseUserManager):
    """
    Creates accounts. The password is always hashed, never stored as typed.
    """

    def create_user(self, username, password, **extra_fields):
        user = self.model(username=username, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, username, password, **extra_fields):
        return self.create_user(username, password, global_role="SUPER_ADMIN", **extra_fields)



# A person who logs in (L03 §2.4). Django only lends the password "safe".
class AppUser(AbstractBaseUser):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=150, unique=True)
    display_name = models.CharField(max_length=150, null=True)
    global_role = models.CharField(max_length=20, db_default='STANDARD')
    is_active = models.BooleanField(db_default=True)
    must_change_password = models.BooleanField(db_default=False)
    temporary_password_expires_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(db_default=Now())
    updated_at = models.DateTimeField(db_default=Now())

    # Initialize user
    objects = AppUserManager()

    USERNAME_FIELD = "username"

    class Meta:
        db_table = "app_user"
        constraints = [
            models.CheckConstraint(
                condition=Q(global_role__in=["SUPER_ADMIN", "STANDARD"]),
                name="app_user_global_role_valid"
            ),
            models.CheckConstraint(
                condition=(
                    Q(must_change_password=True, temporary_password_expires_at__isnull=False)
                    | Q(must_change_password=False, temporary_password_expires_at__isnull=True)
                ),
                name="app_user_temporary_password_consistent",
            ),
        ]

