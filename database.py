from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# כתובת ההתחברות למסד הנתונים (זהה למה שעשינו ב-create_db.py)
# שים לב: אם הגדרת סיסמה ל-MySQL קודם לכן, הוסף אותה לכאן במקום הריק אחרי ה-root:
DATABASE_URL = "mysql+pymysql://root:Benaya25@localhost:3306/carma_db"

# יצירת המנוע שמתקשר עם MySQL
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