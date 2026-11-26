"""Local-only administrator creation. No password arguments, files or log output."""

import argparse
import getpass
import subprocess
import warnings

from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth import hash_password, normalize_username, validate_password
from app.database import DatabaseConfigurationError, get_engine
from app.models import User, WorkOrder


def hidden_input(prompt: str, dialog: bool = False) -> str:
    if dialog:
        # Fixed internal prompts only; credentials return through captured stdout, never logs.
        script = (
            f'text returned of (display dialog "{prompt}" default answer "" '
            'with hidden answer buttons {"取消", "继续"} default button "继续" '
            'cancel button "取消" with title "workorder-lite")'
        )
        result = subprocess.run(
            ["/usr/bin/osascript", "-e", script], capture_output=True, text=True, timeout=180
        )
        if result.returncode:
            raise ValueError("密码输入已取消")
        return result.stdout.removesuffix("\n")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        return getpass.getpass(prompt)


def create_admin(db: Session, username: str, password: str, legacy_ids: list[int]) -> User:
    username = normalize_username(username)
    validate_password(password)
    if db.scalar(select(User.id).where(User.username == username)) is not None:
        raise ValueError("用户名已存在，拒绝覆盖密码或提升角色")
    ids = set(legacy_ids)
    rows = db.scalars(select(WorkOrder).where(WorkOrder.id.in_(ids)).with_for_update()).all()
    if len(rows) != len(ids) or any(row.creator_id is not None for row in rows):
        raise ValueError("指定工单不存在或已归属其他用户，未创建管理员")
    user = User(username=username, password_hash=hash_password(password), role="ADMIN")
    db.add(user)
    db.flush()
    if ids:
        # Explicitly retain updated_at; SQLAlchemy's onupdate must not rewrite legacy timestamps.
        db.execute(
            update(WorkOrder)
            .where(WorkOrder.id.in_(ids))
            .values(
                creator_id=user.id,
                legacy_imported=True,
                updated_at=WorkOrder.updated_at,
            )
        )
    db.commit()
    return user


def main() -> None:
    parser = argparse.ArgumentParser(description="交互创建本机管理员；禁止密码命令行参数")
    parser.add_argument("--username", required=True)
    parser.add_argument(
        "--legacy-order", type=int, action="append", default=[], help="显式指定历史工单 ID，可重复"
    )
    parser.add_argument(
        "--dialog", action="store_true", help="macOS 隐藏输入框（默认终端 getpass）"
    )
    args = parser.parse_args()
    try:
        username = normalize_username(args.username)
        password = hidden_input("请输入新管理员密码（8–72 UTF-8 字节）：", args.dialog)
        validate_password(password)
        if password != hidden_input("请再次输入新管理员密码：", args.dialog):
            raise ValueError("两次密码不一致")
        with Session(get_engine(), expire_on_commit=False) as db:
            user = create_admin(db, username, password, args.legacy_order)
            print(f"管理员 {user.username} 已创建；历史导入工单数：{len(set(args.legacy_order))}")
    except (ValueError, DatabaseConfigurationError) as error:
        raise SystemExit(str(error)) from None
    except (SQLAlchemyError, getpass.GetPassWarning, EOFError, subprocess.TimeoutExpired):
        raise SystemExit("管理员创建失败；请检查配置、连接或安全输入环境，详情已隐藏") from None


if __name__ == "__main__":
    main()
