// Image pixel dimensions — must match source/map.png until tiles replace the overlay
const imgWidth = 7100;
const imgHeight = 4700;

// Default minimum scale floor (0.25 = 25% of native image size)
let minMarkerScale = 0.25;

const minHeightPx = 200;
const calculatedMinZoom = Math.log2(minHeightPx / imgHeight);

const map = L.map('map', {
  crs: L.CRS.Simple,
  minZoom: calculatedMinZoom,
  maxZoom: 2,
  // Continuous zoom (needed for smooth pinch); snap would staircase the gesture
  zoomSnap: 0,
  zoomDelta: 0.5,
  // Avoid elastic bounce when a pinch hits min/max zoom mid-gesture
  bounceAtZoomLimits: false,
  // Slightly less aggressive wheel/trackpad zoom steps
  wheelPxPerZoomLevel: 120
});

const bounds = [[0, 0], [imgHeight, imgWidth]];
L.imageOverlay('source/map.png', bounds).addTo(map);
map.fitBounds(bounds);

function updateMarkerZoomScale(e) {
  // zoomanim provides the in-flight zoom; pinch/wheel use map.getZoom()
  const zoom = e && typeof e.zoom === 'number' ? e.zoom : map.getZoom();
  const naturalZoomScale = Math.min(1, Math.pow(2, zoom));
  const clampedScale = Math.max(minMarkerScale, naturalZoomScale);
  document.documentElement.style.setProperty('--zoom-scale', clampedScale.toFixed(4));
}

// Keep icons locked to live zoom during pinch and animated zoom
map.on('zoom zoomanim', updateMarkerZoomScale);
updateMarkerZoomScale();

const markerCategories = {
  'boss-room': {
    label: 'Boss Room',
    defaultImage: 'assets/icons/ico_boss.png',
    defaultChecked: true,
    layer: L.layerGroup().addTo(map)
  },
  'rail-station': {
    label: 'Rail Station',
    defaultImage: 'assets/icons/ico_station.png',
    defaultChecked: true,
    layer: L.layerGroup().addTo(map)
  },
  'mail-chute': {
    label: 'Mail Chute',
    defaultImage: 'assets/icons/ico_mail.png',
    defaultChecked: true,
    layer: L.layerGroup().addTo(map)
  },
  'medical-dispenser': {
    label: 'Medical Dispenser',
    defaultImage: 'assets/icons/ico_medical.png',
    defaultChecked: true,
    layer: L.layerGroup().addTo(map)
  },
  'npc': {
    label: 'NPC',
    defaultImage: 'assets/icons/ico_npc.png',
    defaultChecked: true,
    layer: L.layerGroup().addTo(map)
  },
  'warp': {
    label: 'Warp',
    defaultImage: 'assets/icons/ico_portal.png',
    defaultChecked: false,
    layer: L.layerGroup()
  }
};

function createMarkerIcon(item, category) {
  const customPath = typeof item.image === 'string' ? item.image.trim() : '';
  const imgSrc = customPath !== '' ? customPath : category.defaultImage;

  return L.divIcon({
    className: '',
    html: `<img src="${imgSrc}" alt="${item.name}" class="custom-marker-img type-${item.type}" />`,
    iconSize: [80, 60],
    iconAnchor: [40, 30],
    popupAnchor: [0, -18]
  });
}

function addCustomMarker(item) {
  const category = markerCategories[item.type];
  if (!category) {
    console.warn(`Unknown marker type "${item.type}" for "${item.name}"`);
    return;
  }

  if (item.type === 'warp') {
    const pointA = [item.from.y, item.from.x];
    const pointB = [item.to.y, item.to.x];

    const popupHtml = `
      <span class="badge">${category.label}</span>
      <h3>${item.name}</h3>
      <p>${item.description}</p>
    `;

    const markerA = L.marker(pointA, { icon: createMarkerIcon(item, category) })
      .bindPopup(`${popupHtml}<p><strong>Endpoint:</strong> ${item.from.label || 'Point A'}</p>`)
      .addTo(category.layer);

    const markerB = L.marker(pointB, { icon: createMarkerIcon(item, category) })
      .bindPopup(`${popupHtml}<p><strong>Endpoint:</strong> ${item.to.label || 'Point B'}</p>`)
      .addTo(category.layer);

    const defaultLineStyle = {
      color: '#57983b',
      weight: 3,
      opacity: 0.75,
      dashArray: '8, 8'
    };

    const highlightLineStyle = {
      color: '#5dfe1f',
      weight: 5,
      opacity: 1,
      dashArray: null
    };

    const line = L.polyline([pointA, pointB], defaultLineStyle)
      .bindPopup(popupHtml)
      .addTo(category.layer);

    const setHighlight = (isActive) => {
      line.setStyle(isActive ? highlightLineStyle : defaultLineStyle);
      if (isActive) line.bringToFront();

      [markerA, markerB].forEach((marker) => {
        const imgEl = marker.getElement()?.querySelector('.custom-marker-img');
        if (imgEl) {
          imgEl.classList.toggle('warp-highlight', isActive);
        }
        marker.setZIndexOffset(isActive ? 1000 : 0);
      });
    };

    [markerA, markerB, line].forEach((layerItem) => {
      layerItem.on('mouseover', () => setHighlight(true));
      layerItem.on('mouseout', () => setHighlight(false));
    });

    return;
  }

  L.marker([item.y, item.x], { icon: createMarkerIcon(item, category) })
    .bindPopup(`
      <span class="badge">${category.label}</span>
      <h3>${item.name}</h3>
      <p>${item.description}</p>
    `)
    .addTo(category.layer);
}

fetch('data/markers.json')
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    return response.json();
  })
  .then((markers) => {
    markers.forEach(addCustomMarker);
  })
  .catch((err) => {
    console.error('Failed to load markers.json:', err);
  });

const filterPanel = document.getElementById('filter-panel');

Object.entries(markerCategories).forEach(([typeKey, category]) => {
  const isChecked = category.defaultChecked !== false;
  if (isChecked) {
    category.layer.addTo(map);
  }

  const label = document.createElement('label');
  label.className = 'filter-item';
  label.innerHTML = `
    <input type="checkbox" value="${typeKey}" ${isChecked ? 'checked' : ''} />
    <img src="${category.defaultImage}" alt="${category.label}" class="filter-icon" />
    <span>${category.label}</span>
  `;

  label.querySelector('input').addEventListener('change', (e) => {
    if (e.target.checked) {
      map.addLayer(category.layer);
    } else {
      map.removeLayer(category.layer);
    }
  });

  filterPanel.appendChild(label);
});

const scaleControl = document.createElement('div');
scaleControl.className = 'scale-control';
scaleControl.innerHTML = `
  <div class="scale-header">
    <span>Min Icon Size</span>
    <span id="min-scale-value">25%</span>
  </div>
  <input
    type="range"
    id="min-scale-slider"
    min="5"
    max="100"
    step="5"
    value="25"
  />
`;
filterPanel.appendChild(scaleControl);

const minScaleSlider = document.getElementById('min-scale-slider');
const minScaleValue = document.getElementById('min-scale-value');

minScaleSlider.addEventListener('input', (e) => {
  const percent = Number(e.target.value);
  minMarkerScale = percent / 100;
  minScaleValue.textContent = `${percent}%`;
  updateMarkerZoomScale();
});

// Dev helper: click to log pixel coordinates (Leaflet Y is bottom-up)
map.on('click', (e) => {
  const x = Math.round(e.latlng.lng);
  const y = Math.round(e.latlng.lat);
  console.log(`Clicked coordinates -> X: ${x}, Y: ${y}`);
});
