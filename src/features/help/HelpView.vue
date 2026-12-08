<script setup lang="ts">
import HelpSectionBody from './HelpSectionBody.vue'
import { generalHelp, helpSections } from './content'
</script>

<template>
  <div class="page help">
    <h1 :id="generalHelp.id" tabindex="-1">Ayuda y glosario</h1>
    <div class="form-intro"><HelpSectionBody :section="generalHelp" /></div>

    <section v-for="section in helpSections" :key="section.id" class="page-section prose" :aria-labelledby="section.id">
      <h2 :id="section.id" tabindex="-1">{{ section.title }}</h2>
      <HelpSectionBody :section="section" anchors />
    </section>

    <section class="page-section" aria-labelledby="glosario">
      <h2 id="glosario" tabindex="-1">Glosario</h2>
      <dl class="glossary">
        <dt id="bajo-pedido" tabindex="-1">Bajo pedido</dt>
        <dd>
          La tienda no guarda botellas selladas: encarga a su proveedor cada botella que pides, y la entrega cuando
          llega. Puede tardar unas semanas.
        </dd>

        <dt id="concentracion" tabindex="-1">Concentración</dt>
        <dd>
          Cuánta esencia tiene un perfume. De menos a más: Eau de Cologne (EDC), Eau de Toilette (EDT), Eau de Parfum
          (EDP) y Parfum. Con más concentración, el aroma suele durar más.
        </dd>

        <dt id="decant" tabindex="-1">Decant</dt>
        <dd>
          Una cantidad pequeña de un perfume, por ejemplo de 5 mililitros, que la tienda pasa de una botella abierta a un
          frasco aparte. Sirve para probar un perfume antes de comprar la botella.
        </dd>

        <dt id="familia-olfativa" tabindex="-1">Familia olfativa</dt>
        <dd>El grupo de aromas al que pertenece un perfume, por ejemplo floral, amaderada, cítrica u oriental.</dd>

        <dt id="notas" tabindex="-1">Notas</dt>
        <dd>
          Los aromas que forman un perfume. Las notas de salida se sienten al aplicarlo, las de corazón después de unos
          minutos y las de fondo son las que duran al final.
        </dd>

        <dt id="pasarela-de-pago" tabindex="-1">Pasarela de pago</dt>
        <dd>El servicio externo, como ONVO o PayPal, en cuya página segura se paga con tarjeta.</dd>

        <dt id="por-cobrar-ahora" tabindex="-1">Por cobrar ahora</dt>
        <dd>La parte del pedido que se paga al crearlo: los decants completos y una parte de las botellas.</dd>

        <dt id="presentacion" tabindex="-1">Presentación</dt>
        <dd>Un tamaño de botella sellada de un perfume, con su precio.</dd>

        <dt id="prueba-de-olores" tabindex="-1">Prueba de olores</dt>
        <dd>
          Una cita en la tienda para oler y probar en la piel los perfumes que elijas, con la ayuda de una persona de
          la tienda. También se le llama cita de prueba.
        </dd>

        <dt id="saldo" tabindex="-1">Saldo</dt>
        <dd>
          La parte de las botellas que queda por pagar después del primer pago. Se paga cuando el pedido está listo para
          entregar.
        </dd>

        <dt id="ml" tabindex="-1"><abbr title="mililitros">ml</abbr></dt>
        <dd>Mililitros, la medida de la cantidad de perfume. Mil mililitros son un litro.</dd>

        <dt id="colones" tabindex="-1">₡ (colones)</dt>
        <dd>El símbolo del colón, la moneda de Costa Rica. Los precios están en colones, sin decimales.</dd>

        <dt id="inteligencia-artificial" tabindex="-1">Inteligencia artificial</dt>
        <dd>
          Un programa que interpreta lo que tú escribes para sugerirte perfumes. Antes de mostrar sus sugerencias, la
          tienda comprueba que esos perfumes existan, estén a la venta y no pasen de tu presupuesto.
        </dd>
      </dl>
    </section>
  </div>
</template>
