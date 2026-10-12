---
name: ordenar-carpetas
description: Ordenar una carpeta (Descargas, Escritorio…) por tipo y fecha
---

1. Mira la carpeta con fs_list (depth 1) y cuenta qué hay: documentos, imágenes, videos, música, comprimidos, instaladores, otros.
2. Propón un plan corto en una lista: qué subcarpetas vas a crear (Documentos, Imágenes, Videos, Música, Comprimidos, Instaladores, Otros; y por año si hay muchos archivos de años distintos) y cuántos archivos van a cada una. No toques archivos que la persona tenga abiertos ni carpetas que ya existan con su propio orden.
3. Espera el sí de la persona. Si quiere otro orden, ajusta el plan.
4. Crea las carpetas con fs_mkdir y mueve con fs_move, de a uno. Nunca borres: lo que no sepas dónde va, a "Otros".
5. Verifica con fs_list que la carpeta quedó como dijiste.
6. Resume en una frase: cuántos archivos moviste y a dónde. Ofrece hacerlo cada semana con un trabajo programado.
