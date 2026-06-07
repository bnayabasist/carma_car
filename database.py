from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from config import DATABASE_URL

# יצירת המנוע (כתובת ההתחברות נטענת מהקונפיג / משתני סביבה).
# pool_pre_ping: בודק שהחיבור חי לפני כל שימוש — חיוני ל-DB serverless כמו Neon
#                שסוגר חיבורים לא-פעילים (מונע "SSL connection has been closed").
# pool_recycle:  ממחזר חיבורים אחרי 5 דקות כדי לא להחזיק חיבור שנסגר בצד השרת.
engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_recycle=300)

# יצירת מפעל חיבורים (SessionMaker)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# פונקציה שמייצרת חיבור חדש לכל עסקת רשת (Request) וסוגרת אותו בסיום
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()