from fastapi import FastAPI
import routes # ייבוא הקובץ עם הראוטים

app = FastAPI()

# חיבור הראוטים לאפליקציה
app.include_router(routes.router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)