from django.http import JsonResponse

# Wakes the server up. Never touches the database, never reveals anything.
def health(request):
    return JsonResponse({"status": "ok"})