// Image pixel dimensions — must match source/map.png until tiles replace the overlay
const imgWidth = 24064;
const imgHeight = 14848;
const minNativeZoom = 4; // Adjust based on your tile generator's max zoom
const maxNativeZoom = 7; // Adjust based on your tile generator's max zoom

// Default minimum scale floor (0.15 = 15% of native image size)
let minMarkerScale = 0.6;
const defaultMarkerScale = 0.6;

// Defaults for the black overlay
let minOverlayScale = 1;
const defaultOverlayScale = 1;

const minHeightPx = 200;

const map = L.map('map', {
  crs: L.CRS.Simple,
  minZoom: 0,
  maxZoom: maxNativeZoom,
  // Continuous zoom (needed for smooth pinch); snap would staircase the gesture
  zoomSnap: 0,
  zoomDelta: 0.5,
  // Avoid elastic bounce when a pinch hits min/max zoom mid-gesture
  bounceAtZoomLimits: false,
  // Slightly less aggressive wheel/trackpad zoom steps
  wheelPxPerZoomLevel: 120
});

const southWest = map.unproject([0, imgHeight], maxNativeZoom);
const northEast = map.unproject([imgWidth, 0], maxNativeZoom);
const bounds = new L.LatLngBounds(southWest, northEast);

// Define the map and fit it to the bounds we established earlier
L.tileLayer('source/tiles/{z}/{x}/{y}.png', {
  className: 'pixelated',
  tileSize: 256,
  minZoom: 0,
  maxZoom: maxNativeZoom,
  minNativeZoom: minNativeZoom,
  maxNativeZoom: maxNativeZoom,
  noWrap: true,
  keepBuffer: 6,
  updateWhenIdle: false,
  updateWhenZooming: false,
  updateInterval: 100,
  bounds: bounds
}).addTo(map);

map.fitBounds(bounds);

// Create a non-interactive black rectangle covering the map bounds
const dimOverlay = L.rectangle([[-100000, -100000], [100000, 100000]], {
  color: '#000000',
  stroke: false,
  fillColor: '#000000',
  fillOpacity: 0,       // Starts completely transparent (0.0 to 1.0)
  interactive: false    // Crucial: lets clicks and drags pass through to the map
}).addTo(map);

// MINIMAP
// -------------------

const baseMiniMapWidth = 220;
const baseMiniMapHeight = 136;
const maxMiniMapScale = 2.5; // Scales up to 2.5x (550 x 340px)
const mapUnitWidth = imgWidth / Math.pow(2, maxNativeZoom); // 188 units

const getMiniMapZoom = (widthPx) => Math.log2(widthPx / mapUnitWidth);

const miniMapImage = L.imageOverlay('source/minimap.png', bounds, {
  className: 'pixelated'
});

const miniMap = new L.Control.MiniMap(miniMapImage, {
  position: 'bottomleft',
  width: baseMiniMapWidth,
  height: baseMiniMapHeight,
  centerFixed: bounds.getCenter(),
  zoomLevelFixed: getMiniMapZoom(baseMiniMapWidth),
  toggleDisplay: true,
  aimingRectOptions: {
    color: '#3742fa',
    weight: 2,
    fillOpacity: 0.15
  },
  mapOptions: {
    crs: L.CRS.Simple,
    zoomSnap: 0
  }
}).addTo(map);

// Move the toggle button into a wrapper above the minimap so overflow:hidden stays intact
const miniMapEl = miniMap.getContainer();
const toggleBtn = miniMapEl.querySelector('.leaflet-control-minimap-toggle-display');

const miniMapWrapper = document.createElement('div');
miniMapWrapper.className = 'minimap-wrapper';

miniMapEl.parentNode.insertBefore(miniMapWrapper, miniMapEl);
miniMapWrapper.appendChild(toggleBtn);
miniMapWrapper.appendChild(miniMapEl);

// DEFINE THE CUSTOM MAP MARKERS
// -------------------

function updateMarkerZoomScale(e) {
  // zoomanim provides the in-flight zoom; pinch/wheel use map.getZoom()
  const zoom = e && typeof e.zoom === 'number' ? e.zoom : map.getZoom();
  const relativeZoom = zoom - maxNativeZoom; 
  const naturalZoomScale = Math.min(1, Math.pow(2, relativeZoom));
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
    defaultChecked: false,
    layer: L.layerGroup()
  },
  'rail-station': {
    label: 'Rail Station',
    defaultImage: 'assets/icons/ico_station.png',
    defaultChecked: true,
    layer: L.layerGroup()
  },
  'mail-chute': {
    label: 'Mail Chute',
    defaultImage: 'assets/icons/ico_mail.png',
    defaultChecked: false,
    layer: L.layerGroup()
  },
  'maintenance-exit': {
    label: 'Maintenance Exit',
    defaultImage: 'assets/icons/ico_maintenance.png',
    defaultChecked: false,
    layer: L.layerGroup()
  },
  'flesh-exit': {
    label: 'Fleshy Exit',
    defaultImage: 'assets/icons/ico_flesh.png',
    defaultChecked: false,
    layer: L.layerGroup()
  },
  'medical-dispenser': {
    label: 'Medical Dispenser',
    defaultImage: 'assets/icons/ico_medical.png',
    defaultChecked: false,
    layer: L.layerGroup()
  },
  'npc': {
    label: 'NPC',
    defaultImage: 'assets/icons/ico_npc.png',
    defaultChecked: false,
    layer: L.layerGroup()
  }/*,
  'warp': {
    label: 'Warp',
    defaultImage: 'assets/icons/ico_portal.png',
    defaultChecked: false,
    layer: L.layerGroup()
  }*/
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

  // Build optional popup image HTML if popupImage is provided in JSON
  const popupImgPath = typeof item.popupImage === 'string' ? item.popupImage.trim() : '';
  const popupImgHtml = popupImgPath !== ''
    ? `<img src="${popupImgPath}" alt="${item.name}" class="popup-preview-img" />`
    : '';

  const popupHtml = `
    <span class="badge">${category.label}</span>
    <h3>${item.name}</h3>
    ${popupImgHtml}
    <p>${item.description}</p>
  `;

  if (item.type === 'warp') {
    const pointA = [item.from.y, item.from.x];
    const pointB = [item.to.y, item.to.x];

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
    .bindPopup(popupHtml)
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

// Wrap the existing <h2> inside a clickable header bar with a toggle arrow
const panelTitle = filterPanel.querySelector('h2');
const headerBar = document.createElement('div');
headerBar.className = 'filter-panel-header';

const toggleArrow = document.createElement('button');
toggleArrow.type = 'button';
toggleArrow.className = 'filter-panel-toggle';
toggleArrow.setAttribute('aria-label', 'Toggle Map Markers menu');
toggleArrow.textContent = '▼';

headerBar.appendChild(panelTitle);
headerBar.appendChild(toggleArrow);
filterPanel.insertBefore(headerBar, filterPanel.firstChild);

// Create a body wrapper so everything below the header collapses cleanly
const filterBody = document.createElement('div');
filterBody.className = 'filter-panel-body';
filterPanel.appendChild(filterBody);

// Start collapsed on mobile screens (<= 768px)
const mobileQuery = window.matchMedia('(max-width: 768px)');

function handleMobileBreakpoint(e) {
  const isMobile = e.matches;
  filterPanel.classList.toggle('mobile-collapsed', isMobile);
  toggleArrow.textContent = isMobile ? '▼' : '▲';
}

// 1. Set the initial state on load
handleMobileBreakpoint(mobileQuery);

// 2. Automatically retract/expand whenever the screen crosses the 768px threshold
mobileQuery.addEventListener('change', handleMobileBreakpoint);

// Tapping anywhere on the header bar toggles the panel open/closed
headerBar.addEventListener('click', () => {
  const isCollapsed = filterPanel.classList.toggle('mobile-collapsed');
  toggleArrow.textContent = isCollapsed ? '▼' : '▲';
});

// Bulk Toggle Row ("Show All" / "Hide All") with state memory
const bulkControl = document.createElement('div');
bulkControl.className = 'bulk-filter-control';
bulkControl.innerHTML = `
  <label class="bulk-filter-item">
    <input type="checkbox" id="show-all-checkbox" />
    <span>Show All</span>
  </label>
  <label class="bulk-filter-item">
    <input type="checkbox" id="hide-all-checkbox" />
    <span>Hide All</span>
  </label>
`;
filterBody.appendChild(bulkControl);

const showAllCheckbox = bulkControl.querySelector('#show-all-checkbox');
const hideAllCheckbox = bulkControl.querySelector('#hide-all-checkbox');

let savedCategoryState = null;

function getCurrentCategoryState() {
  const state = {};
  filterPanel.querySelectorAll('.filter-item input[type="checkbox"]').forEach((cb) => {
    state[cb.value] = cb.checked;
  });
  return state;
}

function applyCategoryState(stateMap) {
  filterPanel.querySelectorAll('.filter-item input[type="checkbox"]').forEach((cb) => {
    const shouldBeChecked = Boolean(stateMap[cb.value]);
    cb.checked = shouldBeChecked;

    const category = markerCategories[cb.value];
    if (!category) return;

    if (shouldBeChecked) {
      map.addLayer(category.layer);
    } else {
      map.removeLayer(category.layer);
    }
  });
}

function syncBulkCheckboxes() {
  const categoryInputs = Array.from(filterPanel.querySelectorAll('.filter-item input[type="checkbox"]'));
  // Automatically unchecks both Show All and Hide All if the user toggles any single item
  showAllCheckbox.checked = categoryInputs.every((cb) => cb.checked);
  hideAllCheckbox.checked = categoryInputs.every((cb) => !cb.checked);
}

function setAllCategories(visible) {
  filterPanel.querySelectorAll('.filter-item input[type="checkbox"]').forEach((cb) => {
    cb.checked = visible;
    const category = markerCategories[cb.value];
    if (!category) return;

    if (visible) {
      map.addLayer(category.layer);
    } else {
      map.removeLayer(category.layer);
    }
  });
  syncBulkCheckboxes();
}

showAllCheckbox.addEventListener('change', (e) => {
  if (e.target.checked) {
    if (!savedCategoryState) {
      savedCategoryState = getCurrentCategoryState();
    }
    setAllCategories(true);
  } else if (savedCategoryState) {
    applyCategoryState(savedCategoryState);
    savedCategoryState = null;
    syncBulkCheckboxes();
  }
});

hideAllCheckbox.addEventListener('change', (e) => {
  if (e.target.checked) {
    if (!savedCategoryState) {
      savedCategoryState = getCurrentCategoryState();
    }
    setAllCategories(false);
  } else if (savedCategoryState) {
    applyCategoryState(savedCategoryState);
    savedCategoryState = null;
    syncBulkCheckboxes();
  }
});

// Category Checkboxes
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
    savedCategoryState = null; // Clears the snapshot
    syncBulkCheckboxes();      // Unchecks Show All / Hide All
  });

  filterBody.appendChild(label);
});

syncBulkCheckboxes();

const scaleControl = document.createElement('div');
scaleControl.className = 'scale-control';
scaleControl.innerHTML = `
  <div class="scale-header">
    <span>Icon Size</span>
    <span id="min-scale-value">60%</span>
  </div>
  <input
    type="range"
    id="min-scale-slider"
    min="5"
    max="200"
    step="5"
    value="60"
  />
`;
filterBody.appendChild(scaleControl);

const overlayControl = document.createElement('div');
overlayControl.className = 'overlay-control';
overlayControl.innerHTML = `
  <div class="scale-header">
    <span>Map Opacity</span>
    <span id="dim-value">100%</span>
  </div>
  <input
    type="range"
    id="dim-slider"
    min="5"
    max="100"
    step="5"
    value="60"
  />
`;
filterBody.appendChild(overlayControl);

const miniMapSizeControl = document.createElement('div');
miniMapSizeControl.className = 'overlay-control'; // Reuses your existing panel slider styles
miniMapSizeControl.innerHTML = `
  <div class="scale-header">
    <span>Minimap Size</span>
    <span id="minimap-size-value">100%</span>
  </div>
  <input
    type="range"
    id="minimap-size-slider"
    min="1"
    max="${maxMiniMapScale}"
    step="0.05"
    value="1"
  />
`;
filterBody.appendChild(miniMapSizeControl);

// Helper: forces the internal minimap to match the exact container size and re-fit bounds
function syncMiniMapBounds() {
  if (!miniMap._miniMap) return;
  miniMap._miniMap.invalidateSize({ animate: false });
  miniMap._miniMap.fitBounds(bounds, { animate: false, padding: [0, 0] });

  // Sync the plugin's internal options so panning the main map won't snap it back
  miniMap.options.zoomLevelFixed = miniMap._miniMap.getZoom();
  miniMap.options.centerFixed = bounds.getCenter();
}

// Keep aligned whenever the minimap is expanded back open
miniMap.on('restore', () => {
  requestAnimationFrame(syncMiniMapBounds);
});

// Refs for the sliders on the marker panel
const miniMapSizeSlider = miniMapSizeControl.querySelector('#minimap-size-slider');
const miniMapSizeValue = miniMapSizeControl.querySelector('#minimap-size-value');

const dimSlider = overlayControl.querySelector('#dim-slider');
const dimValue = overlayControl.querySelector('#dim-value');

const minScaleSlider = scaleControl.querySelector('#min-scale-slider');
const minScaleValue = scaleControl.querySelector('#min-scale-value');

// Hook up listeners to each
miniMapSizeSlider.addEventListener('input', (e) => {
  const scale = parseFloat(e.target.value);
  const newWidth = Math.round(baseMiniMapWidth * scale);
  const newHeight = Math.round(baseMiniMapHeight * scale);
  const newZoom = getMiniMapZoom(newWidth);

  const miniMapContainer = miniMap.getContainer();
  miniMapContainer.style.width = `${newWidth}px`;
  miniMapContainer.style.height = `${newHeight}px`;

  // Update stored plugin options so collapsing/restoring keeps the new size
  miniMap.options.width = newWidth;
  miniMap.options.height = newHeight;
  miniMap.options.zoomLevelFixed = newZoom;

  miniMapSizeValue.textContent = `${Math.round(scale * 100)}%`;

  if (miniMap._miniMap) {
    miniMap._miniMap.invalidateSize({ animate: false });
    miniMap._miniMap.setView(bounds.getCenter(), newZoom, { animate: false });
  }
});

dimSlider.addEventListener('input', (e) => {
  const percent = Number(e.target.value);
  const blackOverlayOpacity = 1 - (percent / 100); // 100% map opacity = 0 black overlay
  dimOverlay.setStyle({ fillOpacity: blackOverlayOpacity });
  dimValue.textContent = `${percent}%`;
});

minScaleSlider.addEventListener('input', (e) => {
  const percent = Number(e.target.value);
  minMarkerScale = percent / 100;
  minScaleValue.textContent = `${percent}%`;
  updateMarkerZoomScale();
});

// Dev helper: click to log pixel coordinates (Leaflet Y is bottom-up)
map.on('click', (e) => {
  const x = Number(e.latlng.lng.toFixed(4));
  const y = Number(e.latlng.lat.toFixed(4));
  const point = map.project(e.latlng, maxNativeZoom);
  console.log(`Clicked coordinates -> X: ${x}, Y: ${y}`);
  console.log(`Full-res pixels -> X: ${Math.round(point.x)}, Y: ${Math.round(point.y)}`);
});

// ABOUT INFO PANEL
// -------------------
const AboutControl = L.Control.extend({
  options: {
    position: 'bottomright'
  },

  onAdd: function () {
    const container = L.DomUtil.create('div', 'about-panel collapsed');

    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);

    container.innerHTML = `
      <div class="about-header">
        <span class="about-credit">Map by Emilia B</span>
        <button type="button" class="about-toggle-btn" aria-label="Toggle About panel">About</button>
      </div>
      <div class="about-body">
        <p class="about-text">Version 1.0<br/><br/>Making this map wouldn't have been possible without the fantastic maps made by Ivan Knjklj, the lovely people from the game's Discord, and of course the Bending Boy himself.<br/><br/>My <a href="http://emilia3delia.bsky.social" target="_blank">bluesky</a> account.</p>
      </div>
    `;

    const toggleBtn = container.querySelector('.about-toggle-btn');
    toggleBtn.addEventListener('click', () => {
      const isCollapsed = container.classList.toggle('collapsed');
      toggleBtn.textContent = isCollapsed ? 'About' : 'Hide';
    });

    return container;
  }
});

new AboutControl().addTo(map);
