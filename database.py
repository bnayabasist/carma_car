from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from config import DATABASE_URL

# יצירת המנוע שמתקשר עם MySQL (כתובת ההתחברות נטענת מהקונפיג / משתני סביבה)
engine = create_engine(DATABASE_URL)

# יצירת מפעל חיבורים (SessionMaker)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# פונקציה שמייצרת חיבור חדש לכל עסקת רשת (Request) וסוגרת אותו בסיום
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()