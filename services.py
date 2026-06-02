# services.py
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from passlib.context import CryptContext
import jwt
from datetime import datetime, timedelta, timezone

class PricingService:
    @staticmethod
    def calculate_dynamic_price(base_price: Decimal, inspection_date: date) -> Decimal:
        today = date.today()
        delta = today - inspection_date
        
        # Prevent negative days if inspection_date is somehow in the future
        days_since_inspection = max(0, delta.days) 
        
        # Formula calculations using Decimal for financial precision
        days_ratio = Decimal(str(days_since_inspection)) / Decimal('365')
        depreciation_factor = Decimal('1') - days_ratio
        
        # Multiplier must not drop below 0.3 (30%)
        multiplier = max(Decimal('0.3'), depreciation_factor)
        
        # Calculate current price
        current_price = base_price * multiplier
        
        # Round to exactly 2 decimal places using standard financial rounding
        return current_price.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    

# הגדרות אבטחה (בסביבת ייצור אמיתית, ה-SECRET_KEY נשמר בקובץ .env מוסתר)
SECRET_KEY = "carma-super-secret-key-for-development-only"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

# מנוע ההצפנה שלנו (bcrypt) כפי שהגדרנו במסמך האפיון
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

class AuthService:
    @staticmethod
    def get_password_hash(password: str) -> str:
        """מצפין את הסיסמה לפני שמירה במסד הנתונים"""
        return pwd_context.hash(password)

    @staticmethod
    def verify_password(plain_password: str, hashed_password: str) -> bool:
        """בודק האם סיסמה שהוזנה בטופס תואמת לסיסמה המוצפנת במסד הנתונים"""
        return pwd_context.verify(plain_password, hashed_password)

    @staticmethod
    def create_access_token(data: dict) -> str:
        """מייצר "תעודת זהות" דיגיטלית (JWT) למשתמש שהתחבר בהצלחה"""
        to_encode = data.copy()
        # הטוקן יפוג בעוד שעה
        expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        to_encode.update({"exp": expire})
        
        # חותם על הטוקן בעזרת המפתח הסודי שלנו
        encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
        return encoded_jwt    