from sqlalchemy import create_engine, text
from Models import Base

# === הגדרת החיבור (ללא שם מסד הנתונים עדיין) ===
# אם התקנת דרך XAMPP (לרוב אין סיסמה ל-root), השתמש בשורה הזו:
DATABASE_URL = "mysql+pymysql://root:@localhost:3306/"

# אם התקנת MySQL רגיל ויש לך סיסמה, העתק את השורה הבאה והחלף את הסיסמה שלך:
# DATABASE_URL = "mysql+pymysql://root:YourPassword@localhost:3306/"

# יצירת חיבור ראשוני לשרת הכללי
engine = create_engine(DATABASE_URL, echo=False)

def init_db():
    print("⏳ מתחבר לשרת ובודק אם carma_db קיים...")
    
    # שלב א': יצירת מסד הנתונים אם הוא לא קיים
    with engine.connect() as conn:
        conn.execute(text("CREATE DATABASE IF NOT EXISTS carma_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"))
    
    print("✅ מסד הנתונים קיים. מתחבר אליו...")
    
    # שלב ב': התחברות ספציפית למסד הנתונים carma_db שיצרנו
    engine_with_db = create_engine(f"{DATABASE_URL}carma_db", echo=True)
    
    print("⏳ מתחיל ליצור את הטבלאות (users, vehicles, inspection_reports, purchases)...")
    
    # שלב ג': יצירת הטבלאות לפי המודלים
    Base.metadata.create_all(bind=engine_with_db)
    
    print("✅ יצירת הטבלאות הסתיימה בהצלחה!")

if __name__ == "__main__":
    init_db()